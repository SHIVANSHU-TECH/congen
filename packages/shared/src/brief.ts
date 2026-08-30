import { z } from 'zod';
import {
  CaptionStyle,
  ContentStyle,
  DurationSeconds,
  RenderTier,
  Tone,
} from './enums.js';

/**
 * Creative brief — the user's input at step 1 of the create flow.
 * This is what the script generator receives.
 */
export const Brief = z.object({
  /** The topic / idea. Free text, the seed for everything. */
  topic: z.string().min(3).max(2000),

  /** Optional extra context, links, or must-include facts. */
  notes: z.string().max(4000).optional(),

  durationSeconds: DurationSeconds,
  contentStyle: ContentStyle,
  tone: Tone,

  /** Custom style/tone free-text when the enum value is 'custom'. */
  customStyle: z.string().max(500).optional(),
  customTone: z.string().max(500).optional(),

  captionStyle: CaptionStyle.default('pill'),
  renderTier: RenderTier.default('standard'),

  /** Optional target language (BCP-47). Defaults to English. */
  language: z.string().min(2).max(10).default('en'),

  /** HeyGen avatar/voice overrides (fall back to env defaults if omitted). */
  avatarId: z.string().optional(),
  voiceId: z.string().optional(),
})
.superRefine((b, ctx) => {
  if (b.contentStyle === 'custom' && !b.customStyle) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'customStyle is required when contentStyle is "custom"',
      path: ['customStyle'],
    });
  }
  if (b.tone === 'custom' && !b.customTone) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'customTone is required when tone is "custom"',
      path: ['customTone'],
    });
  }
});
export type Brief = z.infer<typeof Brief>;

/** A generated script, prior to / alongside the scene plan. */
export const Script = z.object({
  title: z.string().min(1),
  hook: z.string().min(1),
  /** Full narration text (the spoken words end-to-end). */
  body: z.string().min(1),
  cta: z.string().min(1),
  /** Estimated spoken duration in seconds (words / WPM). */
  estimatedDurationSeconds: z.number().positive(),
  wordCount: z.number().int().nonnegative(),
});
export type Script = z.infer<typeof Script>;
