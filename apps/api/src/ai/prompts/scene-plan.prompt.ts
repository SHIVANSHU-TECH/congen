import type { Brief, Script } from '@congen/shared';
import { SCENE_PLAN } from '@congen/shared';
import { briefToText, type VersionedPrompt } from './types.js';

export interface ScenePlanPromptInput {
  brief: Brief;
  script: Script;
}

/**
 * Scene-plan prompt. Turns an approved script into a fully-timed ScenePlan that
 * passes the @congen/shared `ScenePlan` Zod schema:
 *  - scenes are contiguous from start=0, each scene.end == next.start
 *  - total duration ≈ brief.durationSeconds (±2s)
 *  - every enum value is valid; captions carry emphasis substrings that occur
 *    verbatim within the caption text.
 */
export const SCENE_PLAN_PROMPT_V1: VersionedPrompt<ScenePlanPromptInput> = {
  version: 'scene_plan.v1',
  system: [
    'You are a short-form video director. You convert an approved script into a precise, machine-consumable SCENE PLAN that a render engine executes exactly.',
    '',
    'You MUST return ONLY a JSON object (no markdown fences, no prose) with this shape:',
    '{',
    '  "title": string,',
    '  "hook": string,               // the opening scroll-stopper (matches the script hook)',
    '  "duration": number,           // total reel duration in seconds (== target duration)',
    '  "scenes": [',
    '    {',
    '      "id": number,             // 1-based, unique, sequential',
    '      "start": number,          // absolute seconds; first scene starts at 0',
    '      "end": number,            // absolute seconds; must equal the next scene start',
    '      "narration": string,      // exact spoken words for this scene',
    '      "visual_type": "host"|"broll_video"|"broll_image"|"split"|"graphic"|"generated_image",',
    '      "visual_prompt": string,  // concrete, literal description of the visual',
    '      "asset_query": string|null, // short keyword stock-search query; null ONLY for host/graphic-only scenes',
    '      "caption": string,        // on-screen caption (usually the narration, may be condensed)',
    '      "caption_emphasis": [ { "text": string, "color"?: "#RRGGBB" } ], // text MUST be a substring of caption',
    '      "layout": "host"|"broll"|"split"|"auto",',
    '      "motion": "zoom_in"|"zoom_out"|"pan"|"text_reveal"|"fade"|"slide"|"scale"|"emphasis_pop"|"lower_third"|"statistic_card"|"title_card"|"cta"|"none",',
    '      "sfx": "whoosh"|"pop"|"crackle"|"riser"|"impact"|"none",',
    '      "bgm_mood": "tension"|"epic"|"triumph"|"suspense"|"uplifting"|"calm"|"neutral"',
    '    }',
    '  ],',
    '  "cta": { "text": string }',
    '}',
    '',
    'Hard constraints (a plan that violates any of these is rejected):',
    `- Between ${SCENE_PLAN.minScenes} and ${SCENE_PLAN.maxScenes} scenes.`,
    `- Each scene lasts between ${SCENE_PLAN.minSceneSeconds}s and ${SCENE_PLAN.maxSceneSeconds}s.`,
    '- scenes[0].start MUST be 0. Each scene.end MUST equal the following scene.start (no gaps, no overlaps).',
    `- The final scene.end MUST equal "duration" (within ±${SCENE_PLAN.durationToleranceSeconds}s).`,
    '- Every caption_emphasis.text MUST appear verbatim (case-insensitive) inside that scene\'s caption.',
    '- Open on a "host" or high-impact visual for the hook; end on a "cta"-motion scene.',
    '- Vary visuals and motion to sustain retention; use asset_query keywords a stock library (Pexels/Pixabay) would actually match.',
    '- The concatenated narration across all scenes MUST reproduce the full script (hook + body + cta).',
  ].join('\n'),
  build({ brief, script }: ScenePlanPromptInput): string {
    return [
      'Target duration (seconds): ' + brief.durationSeconds,
      '',
      'BRIEF:',
      briefToText(brief),
      '',
      'APPROVED SCRIPT:',
      `Title: ${script.title}`,
      `Hook: ${script.hook}`,
      `Body: ${script.body}`,
      `CTA: ${script.cta}`,
      '',
      `Produce a scene plan whose scenes sum to ${brief.durationSeconds}s. Return the JSON object only.`,
    ].join('\n');
  },
};
