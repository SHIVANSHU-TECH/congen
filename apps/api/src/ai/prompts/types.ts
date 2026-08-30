import type { Brief } from '@congen/shared';

/**
 * A versioned prompt. `build(input)` produces the user message; `system` is the
 * system prompt; `version` is recorded on every GenerationEvent for A/B analysis.
 */
export interface VersionedPrompt<TInput> {
  version: string;
  system: string;
  build(input: TInput): string;
}

/** Describe the brief in a compact, model-friendly block. */
export function briefToText(brief: Brief): string {
  const style =
    brief.contentStyle === 'custom'
      ? `custom (${brief.customStyle ?? ''})`
      : brief.contentStyle;
  const tone =
    brief.tone === 'custom' ? `custom (${brief.customTone ?? ''})` : brief.tone;
  const lines = [
    `Topic: ${brief.topic}`,
    brief.notes ? `Notes / must-include: ${brief.notes}` : null,
    `Target duration: ${brief.durationSeconds} seconds`,
    `Content style: ${style}`,
    `Tone: ${tone}`,
    `Language: ${brief.language}`,
    `Caption style: ${brief.captionStyle}`,
  ].filter(Boolean);
  return lines.join('\n');
}
