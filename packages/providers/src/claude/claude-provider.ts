/**
 * ClaudeProvider — AIProvider backed by the Anthropic Messages API.
 *
 * Auth: per-user BYO API key ('api') or platform key ('managed'). Subscription
 * OAuth is intentionally NOT supported (prohibited for hosted SaaS — see the
 * architecture report). All model output is Zod-validated against @congen/shared
 * before it leaves this class, with a single schema-repair retry.
 */

import Anthropic from '@anthropic-ai/sdk';
import {
  Script,
  ScenePlan,
  Scene,
  parseScenePlan,
  type Brief,
} from '@congen/shared';
import { z } from 'zod';
import {
  type AIProvider,
  type AIResult,
  type AuthMode,
  type ClaudeApiCredential,
  type ClaudeManagedCredential,
  type GenerateScriptInput,
  type GenerateScenePlanInput,
  type RegenerateSceneInput,
  type UsageStats,
  ProviderError,
} from '../types.js';

const DEFAULT_MODEL = 'claude-sonnet-5';
const MAX_TOKENS = 8000;
const PROMPT_VERSION = 'v1';

/** $/1M tokens. Only used to attribute cost on the managed tier. */
const PRICING: Record<string, { in: number; out: number }> = {
  'claude-opus-5': { in: 5, out: 25 },
  'claude-sonnet-5': { in: 2, out: 10 },
  'claude-haiku-4-5': { in: 1, out: 5 },
};

export interface ClaudeProviderOptions {
  model?: string;
}

export class ClaudeProvider implements AIProvider {
  readonly kind = 'claude' as const;
  readonly authMode: AuthMode;
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly billed: boolean;

  constructor(
    credential: ClaudeApiCredential | ClaudeManagedCredential,
    opts: ClaudeProviderOptions = {},
  ) {
    this.authMode = credential.mode;
    this.billed = credential.mode === 'managed';
    this.model = opts.model ?? DEFAULT_MODEL;
    this.client = new Anthropic({ apiKey: credential.apiKey });
  }

  async generateScript(input: GenerateScriptInput): Promise<AIResult<Script>> {
    const { brief } = input;
    const system =
      'You are a senior short-form video scriptwriter. Return ONLY a JSON object ' +
      'matching: {title, hook, body, cta, estimatedDurationSeconds, wordCount}. ' +
      'body is the full spoken narration. No markdown, no commentary.';
    const user =
      `Write a ${brief.durationSeconds}s ${brief.contentStyle} script in a ${brief.tone} tone.\n` +
      `Topic: ${brief.topic}\n` +
      (brief.notes ? `Notes: ${brief.notes}\n` : '') +
      `Language: ${brief.language ?? 'en'}. Aim for ~${Math.round(brief.durationSeconds * 2.6)} words.`;
    return this.generateValidated<Script>(Script, system, user, 'script');
  }

  async generateScenePlan(
    input: GenerateScenePlanInput,
  ): Promise<AIResult<ScenePlan>> {
    const { brief, script } = input;
    const system =
      'You are a short-form video scene planner. Return ONLY a JSON object ' +
      'matching the ScenePlan contract: {title, hook, duration, scenes[], cta:{text}}. ' +
      'Each scene: {id (1-based, unique), start, end, narration, visual_type, ' +
      'visual_prompt, asset_query (or null), caption, caption_emphasis[], layout, ' +
      'motion, sfx, bgm_mood}. Scenes MUST be contiguous (scene[i].end == ' +
      'scene[i+1].start), the first scene starts at 0, and the last scene ends at ' +
      `duration (±2s). Every caption_emphasis.text must be a substring of that ` +
      'scene caption. No markdown, no commentary.';
    const user =
      `Target duration: ${brief.durationSeconds}s. Caption style: ${brief.captionStyle}.\n` +
      `Title: ${script.title}\nHook: ${script.hook}\n` +
      `Narration: ${script.body}\nCTA: ${script.cta}`;
    return this.generateValidated<ScenePlan>(
      ScenePlan,
      system,
      user,
      'scene_plan',
      (raw) => {
        const r = parseScenePlan(raw);
        return r.ok
          ? { success: true as const, data: r.plan }
          : { success: false as const, error: r.error };
      },
    );
  }

  async regenerateScene(
    input: RegenerateSceneInput,
  ): Promise<AIResult<Scene>> {
    const { plan, sceneId, instruction } = input;
    const original = plan.scenes.find((s) => s.id === sceneId);
    if (!original) {
      throw new ProviderError('claude', 'invalid_output', `scene ${sceneId} not found`);
    }
    const system =
      'Rewrite a single reel scene. Return ONLY the JSON object for that one ' +
      'scene, same shape as before. Keep the SAME id, start and end so the ' +
      'timeline stays contiguous.';
    const user =
      `Fixed timing: id=${original.id}, start=${original.start}, end=${original.end}.\n` +
      (instruction ? `Instruction: ${instruction}\n` : '') +
      `Current scene: ${JSON.stringify(original)}`;
    const result = await this.generateValidated<Scene>(Scene, system, user, 'scene');
    // Enforce timing invariants regardless of what the model returned.
    result.data = { ...result.data, id: original.id, start: original.start, end: original.end };
    return result;
  }

  // ---- internals -----------------------------------------------------------

  private async generateValidated<T>(
    schema: z.ZodType<T, z.ZodTypeDef, any>,
    system: string,
    user: string,
    kind: string,
    customParse?: (
      raw: unknown,
    ) => { success: true; data: T } | { success: false; error: z.ZodError },
  ): Promise<AIResult<T>> {
    const parse = customParse ?? ((raw: unknown) => {
      const r = schema.safeParse(raw);
      return r.success
        ? { success: true as const, data: r.data }
        : { success: false as const, error: r.error };
    });

    const first = await this.callModel(system, [{ role: 'user', content: user }]);
    let usageIn = first.inputTokens;
    let usageOut = first.outputTokens;

    let parsed = parse(this.extractJson(first.text, kind));
    let repaired = false;

    if (!parsed.success) {
      // Single repair pass: hand back the validation errors and the bad output.
      repaired = true;
      const errText = parsed.error.issues
        .map((i) => `- ${i.path.join('.')}: ${i.message}`)
        .join('\n');
      const repair = await this.callModel(system, [
        { role: 'user', content: user },
        {
          role: 'user',
          content:
            `Your previous output failed validation:\n${errText}\n\n` +
            `Previous output:\n${first.text}\n\nReturn ONLY the corrected JSON.`,
        },
      ]);
      usageIn += repair.inputTokens;
      usageOut += repair.outputTokens;
      parsed = parse(this.extractJson(repair.text, kind));
    }

    if (!parsed.success) {
      throw new ProviderError(
        'claude',
        'invalid_output',
        `Claude ${kind} output failed schema validation after repair`,
      );
    }
    return { data: parsed.data, usage: this.usage(usageIn, usageOut), repaired };
  }

  private async callModel(
    system: string,
    messages: Anthropic.MessageParam[],
  ): Promise<{ text: string; inputTokens: number; outputTokens: number }> {
    try {
      const res = await this.client.messages.create({
        model: this.model,
        max_tokens: MAX_TOKENS,
        system,
        messages,
      });
      const text = res.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('');
      return {
        text,
        inputTokens: res.usage.input_tokens,
        outputTokens: res.usage.output_tokens,
      };
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) {
        throw new ProviderError('claude', 'reauth_required', 'Claude API key rejected');
      }
      if (err instanceof Anthropic.RateLimitError) {
        throw new ProviderError('claude', 'rate_limited', 'Claude rate limited', true);
      }
      throw new ProviderError('claude', 'provider_error', (err as Error).message, true);
    }
  }

  private extractJson(text: string, kind: string): unknown {
    let t = text.trim();
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence?.[1]) t = fence[1].trim();
    const start = t.indexOf('{');
    const end = t.lastIndexOf('}');
    if (start === -1 || end === -1 || end < start) {
      throw new ProviderError('claude', 'invalid_output', `no JSON object in ${kind} output`);
    }
    try {
      return JSON.parse(t.slice(start, end + 1));
    } catch {
      throw new ProviderError('claude', 'invalid_output', `unparseable JSON in ${kind} output`);
    }
  }

  private usage(inputTokens: number, outputTokens: number): UsageStats {
    const p = PRICING[this.model];
    const costUsd =
      this.billed && p
        ? (inputTokens / 1e6) * p.in + (outputTokens / 1e6) * p.out
        : 0;
    return { model: this.model, inputTokens, outputTokens, costUsd, promptVersion: PROMPT_VERSION } as UsageStats;
  }
}
