import { z } from 'zod';
import { BgmMood, Layout, Motion, Sfx, VisualType } from './enums.js';
import { SCENE_PLAN } from './constants.js';

/**
 * THE scene-plan contract — the single source of truth for the render pipeline.
 *
 * The AI scene planner emits JSON matching `ScenePlan`. It is validated here
 * (Zod) before ANYTHING downstream touches it. The Python render worker consumes
 * the exact same shape. Never pass unvalidated AI output into FFmpeg.
 *
 * Rules enforced beyond field-level types:
 *  - scenes are contiguous and ordered (scene[i].end == scene[i+1].start)
 *  - first scene starts at 0
 *  - total duration ≈ requested duration (checked separately against the brief)
 */

/** A single emphasized keyword/phrase within a caption. */
export const CaptionEmphasis = z.object({
  /** The exact substring within `caption` to emphasize (must occur in it). */
  text: z.string().min(1),
  /** Optional hex color override, e.g. "#FFD24C". */
  color: z
    .string()
    .regex(/^#([0-9a-fA-F]{6})$/, 'must be a 6-digit hex color')
    .optional(),
});
export type CaptionEmphasis = z.infer<typeof CaptionEmphasis>;

export const Scene = z
  .object({
    /** Stable 1-based scene id, unique within the plan. */
    id: z.number().int().positive(),

    /** Absolute start/end seconds on the master timeline. */
    start: z.number().min(0),
    end: z.number().positive(),

    /** The exact words spoken by the avatar/VO in this scene. */
    narration: z.string().min(1),

    /** What fills the frame. */
    visual_type: VisualType,

    /**
     * A descriptive prompt for the visual (used for generated images and as
     * human-readable intent). Keep concrete and literal.
     */
    visual_prompt: z.string().min(1),

    /**
     * Stock-search query for Pexels/Pixabay. Short, keyword-style.
     * Required unless the visual is host-only or purely generated.
     */
    asset_query: z.string().min(1).nullable(),

    /** On-screen caption text (usually == narration, may be condensed). */
    caption: z.string().min(1),

    /** Words within the caption to emphasize (big/colored). */
    caption_emphasis: z.array(CaptionEmphasis).default([]),

    /** Frame layout; 'auto' lets the planner/worker decide. */
    layout: Layout.default('auto'),

    /** Primary motion applied to the visual/text. */
    motion: Motion.default('none'),

    /** Semantic SFX for this scene's entrance/beat. */
    sfx: Sfx.default('none'),

    /** BGM mood section this scene belongs to. */
    bgm_mood: BgmMood.default('neutral'),
  })
  .refine((s) => s.end > s.start, {
    message: 'scene.end must be greater than scene.start',
    path: ['end'],
  })
  .refine(
    (s) => {
      const dur = s.end - s.start;
      return (
        dur >= SCENE_PLAN.minSceneSeconds && dur <= SCENE_PLAN.maxSceneSeconds
      );
    },
    {
      message: `scene duration must be between ${SCENE_PLAN.minSceneSeconds}s and ${SCENE_PLAN.maxSceneSeconds}s`,
      path: ['end'],
    },
  )
  .refine(
    (s) =>
      s.caption_emphasis.every((e) =>
        s.caption.toLowerCase().includes(e.text.toLowerCase()),
      ),
    {
      message: 'every caption_emphasis.text must occur within the caption',
      path: ['caption_emphasis'],
    },
  );
export type Scene = z.infer<typeof Scene>;

/** Call-to-action shown at the end of the reel. */
export const Cta = z.object({
  text: z.string().min(1),
});
export type Cta = z.infer<typeof Cta>;

export const ScenePlan = z
  .object({
    /** Reel title (internal + used for title card). */
    title: z.string().min(1),

    /** The opening hook line (first 1–2s must stop the scroll). */
    hook: z.string().min(1),

    /** Target duration in seconds (matches the brief). */
    duration: z.number().positive(),

    scenes: z
      .array(Scene)
      .min(SCENE_PLAN.minScenes)
      .max(SCENE_PLAN.maxScenes),

    cta: Cta,
  })
  .superRefine((plan, ctx) => {
    const scenes = plan.scenes;

    // First scene must start at 0.
    if (scenes[0] && scenes[0].start !== 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'first scene must start at 0',
        path: ['scenes', 0, 'start'],
      });
    }

    // Contiguity + ordering + unique ids.
    const seenIds = new Set<number>();
    for (let i = 0; i < scenes.length; i++) {
      const s = scenes[i]!;
      if (seenIds.has(s.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `duplicate scene id ${s.id}`,
          path: ['scenes', i, 'id'],
        });
      }
      seenIds.add(s.id);

      const prev = scenes[i - 1];
      if (prev && Math.abs(s.start - prev.end) > 0.001) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `scene ${i} must start where scene ${i - 1} ends (gap/overlap not allowed)`,
          path: ['scenes', i, 'start'],
        });
      }
    }

    // Total timeline length must match the declared duration.
    const last = scenes[scenes.length - 1];
    if (last && Math.abs(last.end - plan.duration) > SCENE_PLAN.durationToleranceSeconds) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `scenes end at ${last.end}s but plan.duration is ${plan.duration}s (tolerance ±${SCENE_PLAN.durationToleranceSeconds}s)`,
        path: ['scenes'],
      });
    }
  });
export type ScenePlan = z.infer<typeof ScenePlan>;

/**
 * Parse + validate raw AI output into a ScenePlan.
 * Returns a discriminated result so callers can trigger a repair pass on
 * failure instead of throwing into the render pipeline.
 */
export function parseScenePlan(
  raw: unknown,
):
  | { ok: true; plan: ScenePlan }
  | { ok: false; error: z.ZodError } {
  const result = ScenePlan.safeParse(raw);
  if (result.success) return { ok: true, plan: result.data };
  return { ok: false, error: result.error };
}
