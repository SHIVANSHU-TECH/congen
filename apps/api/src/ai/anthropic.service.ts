import { Injectable, Logger } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import type { GenerationType } from '@prisma/client';
import type { ZodType, ZodTypeDef } from 'zod';
import { ZodError } from 'zod';
import { EnvService } from '../config/env.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProviderConnectionService } from '../connections/provider-connection.service.js';

export interface StructuredCallArgs<T> {
  /** GenerationEvent.type (audit + cost accounting). */
  type: GenerationType;
  /** Recorded on the event for prompt A/B analysis (e.g. "script.v1"). */
  promptVersion: string;
  system: string;
  user: string;
  /**
   * The @congen/shared (or local) schema the response MUST satisfy.
   * Input is `any` so schemas built from ZodEffects/defaults (whose input
   * type differs from their output type) are accepted.
   */
  schema: ZodType<T, ZodTypeDef, any>;
  userId: string;
  projectId?: string | undefined;
  maxTokens?: number;
}

const DEFAULT_MAX_TOKENS = 4096;

/**
 * Anthropic Messages API client. Every structured call:
 *  1. sends system + user prompt,
 *  2. extracts JSON from the response,
 *  3. validates it against the provided Zod schema,
 *  4. on failure, performs ONE repair retry feeding the Zod error back,
 *  5. records a GenerationEvent (model, promptVersion, token usage).
 *
 * Unvalidated model output is NEVER returned to callers.
 */
@Injectable()
export class AnthropicService {
  private readonly logger = new Logger(AnthropicService.name);

  constructor(
    private readonly env: EnvService,
    private readonly prisma: PrismaService,
    private readonly connections: ProviderConnectionService,
  ) {}

  async generateStructured<T>(args: StructuredCallArgs<T>): Promise<T> {
    const maxTokens = args.maxTokens ?? DEFAULT_MAX_TOKENS;
    // Resolve the per-user Claude credential (BYO key, or managed fallback).
    // Usage is billed to the credential owner — never a shared platform key
    // unless the managed tier is explicitly configured.
    const auth = await this.connections.resolveClaudeAuth(args.userId);
    const client = new Anthropic({ apiKey: auth.apiKey });
    const model = auth.model;
    let inputTokens = 0;
    let outputTokens = 0;

    const call = async (userContent: string): Promise<string> => {
      const res = await client.messages.create({
        model,
        max_tokens: maxTokens,
        system: args.system,
        messages: [{ role: 'user', content: userContent }],
      });
      inputTokens += res.usage?.input_tokens ?? 0;
      outputTokens += res.usage?.output_tokens ?? 0;
      return this.extractText(res);
    };

    let lastRaw = '';
    let validationError: ZodError | Error | null = null;
    try {
      // ---- attempt 1 ----
      lastRaw = await call(args.user);
      const first = args.schema.safeParse(this.extractJson(lastRaw));
      if (first.success) {
        return first.data;
      }
      validationError = first.error;

      // ---- attempt 2: repair ----
      this.logger.warn(
        `[${args.promptVersion}] first response failed validation; attempting one repair.`,
      );
      const repairPrompt = this.buildRepairPrompt(
        args.user,
        lastRaw,
        first.error,
      );
      lastRaw = await call(repairPrompt);
      const second = args.schema.safeParse(this.extractJson(lastRaw));
      if (second.success) {
        return second.data;
      }
      validationError = second.error;
      throw new Error(
        `AI response failed schema validation after repair (${args.promptVersion}): ${second.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; ')}`,
      );
    } finally {
      await this.recordEvent(args, model, inputTokens, outputTokens, validationError);
    }
  }

  private buildRepairPrompt(
    originalUser: string,
    badOutput: string,
    error: ZodError,
  ): string {
    const issues = error.issues
      .map((i) => `- ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    return [
      originalUser,
      '',
      '--- REPAIR ---',
      'Your previous response was invalid. Here is what you returned:',
      badOutput,
      '',
      'It failed validation with these errors:',
      issues,
      '',
      'Return a corrected JSON object that fixes ALL of the above. Output ONLY the JSON, no commentary, no markdown fences.',
    ].join('\n');
  }

  /** Concatenate all text blocks from a Messages response. */
  private extractText(res: Anthropic.Message): string {
    return res.content
      .filter(
        (b): b is Anthropic.TextBlock => b.type === 'text',
      )
      .map((b) => b.text)
      .join('\n')
      .trim();
  }

  /** Pull the JSON payload out of a model response (tolerates fences/prose). */
  private extractJson(raw: string): unknown {
    let text = raw.trim();
    // Strip ```json ... ``` or ``` ... ``` fences.
    const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence && fence[1]) {
      text = fence[1].trim();
    }
    // Fall back to the first {...} or [...] span if there is surrounding prose.
    if (!(text.startsWith('{') || text.startsWith('['))) {
      const objStart = text.indexOf('{');
      const arrStart = text.indexOf('[');
      const start =
        objStart === -1
          ? arrStart
          : arrStart === -1
            ? objStart
            : Math.min(objStart, arrStart);
      const lastObj = text.lastIndexOf('}');
      const lastArr = text.lastIndexOf(']');
      const end = Math.max(lastObj, lastArr);
      if (start !== -1 && end !== -1 && end > start) {
        text = text.slice(start, end + 1);
      }
    }
    try {
      return JSON.parse(text);
    } catch {
      // Return the raw string; schema validation will reject it and trigger repair.
      return raw;
    }
  }

  private async recordEvent<T>(
    args: StructuredCallArgs<T>,
    model: string,
    inputTokens: number,
    outputTokens: number,
    error: ZodError | Error | null,
  ): Promise<void> {
    try {
      await this.prisma.generationEvent.create({
        data: {
          userId: args.userId,
          projectId: args.projectId ?? null,
          type: args.type,
          model,
          promptVersion: args.promptVersion,
          inputTokens,
          outputTokens,
          costUsd: 0,
          meta: error ? { failed: true } : undefined,
        },
      });
    } catch (err) {
      // Never let audit logging break the request path.
      this.logger.error(
        `Failed to record GenerationEvent: ${(err as Error).message}`,
      );
    }
  }
}
