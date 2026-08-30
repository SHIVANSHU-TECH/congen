import { z } from 'zod';

/**
 * Shared vocabulary for the reel pipeline.
 * Every enum is a Zod enum so it doubles as a runtime validator and a TS type.
 * Keep these values stable — they are persisted in the DB and consumed by the
 * Python render worker via the scene-plan JSON contract.
 */

// ---- Creative brief options ------------------------------------------------

export const DurationSeconds = z.union([
  z.literal(15),
  z.literal(30),
  z.literal(45),
  z.literal(60),
]);
export type DurationSeconds = z.infer<typeof DurationSeconds>;

export const ContentStyle = z.enum([
  'educational',
  'news',
  'storytelling',
  'explainer',
  'product',
  'opinion',
  'cinematic',
  'custom',
]);
export type ContentStyle = z.infer<typeof ContentStyle>;

export const Tone = z.enum([
  'energetic',
  'professional',
  'cinematic',
  'conversational',
  'serious',
  'provocative',
  'custom',
]);
export type Tone = z.infer<typeof Tone>;

/** Caption render styles (see workers/render/captions/styles.py). */
export const CaptionStyle = z.enum([
  'pill', // standard pill (default)
  'bold_emphasis', // pill + large emphasized keywords
  'minimal', // thin text, no background
  'kinetic', // word-by-word pop-in
]);
export type CaptionStyle = z.infer<typeof CaptionStyle>;

/** Frame layout for a scene (Auto = let the scene planner choose). */
export const Layout = z.enum(['host', 'broll', 'split', 'auto']);
export type Layout = z.infer<typeof Layout>;

// ---- Scene-level vocabulary ------------------------------------------------

/** What fills the scene visually. */
export const VisualType = z.enum([
  'host', // full-frame talking-head avatar
  'broll_video', // stock video clip
  'broll_image', // stock still (Ken Burns)
  'split', // b-roll (top) + avatar (bottom)
  'graphic', // motion-graphic / stat card only
  'generated_image', // AI-generated fallback still
]);
export type VisualType = z.infer<typeof VisualType>;

/** Motion applied to the scene's primary visual / text. */
export const Motion = z.enum([
  'zoom_in',
  'zoom_out',
  'pan',
  'text_reveal',
  'fade',
  'slide',
  'scale',
  'emphasis_pop',
  'lower_third',
  'statistic_card',
  'title_card',
  'cta',
  'none',
]);
export type Motion = z.infer<typeof Motion>;

/** Semantic SFX events — every SFX must have a reason. */
export const Sfx = z.enum(['whoosh', 'pop', 'crackle', 'riser', 'impact', 'none']);
export type Sfx = z.infer<typeof Sfx>;

/** BGM mood section — drives the 3-section mood-matched score. */
export const BgmMood = z.enum([
  'tension',
  'epic',
  'triumph',
  'suspense',
  'uplifting',
  'calm',
  'neutral',
]);
export type BgmMood = z.infer<typeof BgmMood>;

// ---- Assets ----------------------------------------------------------------

export const AssetSource = z.enum([
  'pexels',
  'pixabay',
  'generated',
  'avatar',
  'upload',
]);
export type AssetSource = z.infer<typeof AssetSource>;

export const AssetKind = z.enum(['video', 'image']);
export type AssetKind = z.infer<typeof AssetKind>;

export const AssetOrientation = z.enum(['portrait', 'landscape', 'square']);
export type AssetOrientation = z.infer<typeof AssetOrientation>;

// ---- Pipeline / jobs -------------------------------------------------------

export const RenderTier = z.enum(['standard', 'premium']);
export type RenderTier = z.infer<typeof RenderTier>;

/** Lifecycle of a Project through the human-in-the-loop workflow. */
export const ProjectStatus = z.enum([
  'draft', // brief not yet submitted
  'script_review', // script + scene plan generated, awaiting approval
  'assets_review', // assets sourced, awaiting approval
  'avatar_review', // avatar generated, awaiting approval
  'rendering', // render job queued/processing
  'completed', // final reel ready
  'failed',
]);
export type ProjectStatus = z.infer<typeof ProjectStatus>;

/** BullMQ job status mirror. */
export const JobStatus = z.enum([
  'queued',
  'processing',
  'completed',
  'failed',
  'cancelled',
]);
export type JobStatus = z.infer<typeof JobStatus>;

/**
 * Ordered render-worker stages. Progress is reported as the worker advances
 * through these — never a fabricated percentage.
 */
export const RenderStage = z.enum([
  'preparing',
  'parsing_script',
  'processing_avatar',
  'processing_assets',
  'building_scenes',
  'rendering_captions',
  'motion_graphics',
  'mixing_audio',
  'applying_transitions',
  'encoding',
  'quality_check',
  'uploading',
  'done',
]);
export type RenderStage = z.infer<typeof RenderStage>;

export const RENDER_STAGE_ORDER: RenderStage[] = [
  'preparing',
  'parsing_script',
  'processing_avatar',
  'processing_assets',
  'building_scenes',
  'rendering_captions',
  'motion_graphics',
  'mixing_audio',
  'applying_transitions',
  'encoding',
  'quality_check',
  'uploading',
  'done',
];

/** Human-readable labels for the render progress timeline UI. */
export const RENDER_STAGE_LABELS: Record<RenderStage, string> = {
  preparing: 'Preparing render',
  parsing_script: 'Parsing scene plan',
  processing_avatar: 'Processing avatar clips',
  processing_assets: 'Processing b-roll & assets',
  building_scenes: 'Composing scenes',
  rendering_captions: 'Rendering captions',
  motion_graphics: 'Applying motion graphics',
  mixing_audio: 'Mixing audio (voice · BGM · SFX)',
  applying_transitions: 'Applying transitions & light leaks',
  encoding: 'Final encoding (H.264)',
  quality_check: 'Running quality checks',
  uploading: 'Uploading to storage',
  done: 'Done',
};
