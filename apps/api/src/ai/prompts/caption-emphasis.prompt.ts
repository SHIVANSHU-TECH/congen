import type { VersionedPrompt } from './types.js';

export interface CaptionEmphasisPromptInput {
  caption: string;
}

/**
 * Caption-emphasis prompt. Picks the 1-3 highest-impact words/phrases in a
 * caption to visually emphasize (kinetic/bold styles). Every returned `text`
 * MUST be a verbatim substring of the caption. Output is validated against the
 * local CaptionEmphasisResult schema; callers additionally drop any span that
 * does not occur in the caption.
 */
export const CAPTION_EMPHASIS_PROMPT_V1: VersionedPrompt<CaptionEmphasisPromptInput> =
  {
    version: 'caption_emphasis.v1',
    system: [
      'You choose which words in a short-form video caption to visually emphasize.',
      'Pick the 1-3 most impactful words or short phrases (numbers, power words, the payoff).',
      'Each emphasized "text" MUST be an EXACT substring of the caption (same casing and spelling).',
      'Optionally assign a 6-digit hex color (e.g. "#FFD24C") to at most one span.',
      '',
      'Return ONLY JSON (no fences): { "emphasis": [ { "text": string, "color"?: "#RRGGBB" } ] }',
    ].join('\n'),
    build({ caption }: CaptionEmphasisPromptInput): string {
      return [
        `Caption: "${caption}"`,
        'Return the JSON object only.',
      ].join('\n');
    },
  };
