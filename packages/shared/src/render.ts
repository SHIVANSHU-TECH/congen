import { z } from 'zod';
import {
  AssetKind,
  AssetOrientation,
  AssetSource,
  JobStatus,
  RenderStage,
  RenderTier,
} from './enums.js';

/**
 * Asset + render/QC contracts shared between api, worker and web.
 */

// ---- Assets ----------------------------------------------------------------

/** A sourced media asset (stock or generated) attached to a scene. */
export const Asset = z.object({
  id: z.string(),
  sceneId: z.number().int().positive(),
  source: AssetSource,
  kind: AssetKind,
  orientation: AssetOrientation,

  /** Remote URL the asset was fetched from (provider URL). */
  sourceUrl: z.string().url(),
  /** R2 key once downloaded/normalized (null until stored). */
  storageKey: z.string().nullable().default(null),

  width: z.number().int().positive(),
  height: z.number().int().positive(),
  durationSeconds: z.number().nonnegative().nullable().default(null),

  /**
   * Quality score [0..1] used to rank candidates (resolution, orientation
   * match, relevance). Higher wins.
   */
  score: z.number().min(0).max(1),

  /** Provider attribution (required by Pexels/Pixabay TOS). */
  attribution: z
    .object({
      author: z.string().optional(),
      authorUrl: z.string().url().optional(),
      providerUrl: z.string().url().optional(),
    })
    .optional(),
});
export type Asset = z.infer<typeof Asset>;

// ---- Avatar ----------------------------------------------------------------

export const AvatarRender = z.object({
  id: z.string(),
  provider: z.literal('heygen'),
  /** HeyGen video/job id (server-side only). */
  providerJobId: z.string(),
  status: JobStatus,
  /** R2 key of the downloaded avatar clip once complete. */
  storageKey: z.string().nullable().default(null),
  durationSeconds: z.number().nonnegative().nullable().default(null),
});
export type AvatarRender = z.infer<typeof AvatarRender>;

// ---- Render job ------------------------------------------------------------

/** Progress reported by the worker as it advances through the stages. */
export const RenderProgress = z.object({
  stage: RenderStage,
  /** 0..1 within the current stage (optional; may be coarse). */
  stageProgress: z.number().min(0).max(1).default(0),
  message: z.string().optional(),
});
export type RenderProgress = z.infer<typeof RenderProgress>;

export const RenderJob = z.object({
  id: z.string(),
  projectId: z.string(),
  tier: RenderTier,
  status: JobStatus,
  progress: RenderProgress.nullable().default(null),
  /** R2 key of the final reel once done. */
  outputKey: z.string().nullable().default(null),
  thumbnailKey: z.string().nullable().default(null),
  error: z.string().nullable().default(null),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type RenderJob = z.infer<typeof RenderJob>;

// ---- Quality check ---------------------------------------------------------

/** A single automated quality-check result. */
export const QualityCheck = z.object({
  name: z.string(),
  passed: z.boolean(),
  /** Measured value + expected range for transparency. */
  detail: z.string().optional(),
  severity: z.enum(['info', 'warn', 'error']).default('info'),
});
export type QualityCheck = z.infer<typeof QualityCheck>;

export const QualityReport = z.object({
  passed: z.boolean(),
  checks: z.array(QualityCheck),
  /** Measured master loudness / peak for the record. */
  measuredLufs: z.number().nullable().default(null),
  measuredTruePeakDb: z.number().nullable().default(null),
  durationSeconds: z.number().nonnegative().nullable().default(null),
  width: z.number().int().positive().nullable().default(null),
  height: z.number().int().positive().nullable().default(null),
});
export type QualityReport = z.infer<typeof QualityReport>;

// ---- Worker job payload (api -> render worker) -----------------------------

/**
 * The exact payload enqueued for the Python render worker. Self-contained:
 * the worker needs no DB access beyond what's here (it fetches assets by key).
 */
export const RenderJobPayload = z.object({
  jobId: z.string(),
  projectId: z.string(),
  tier: RenderTier,
  captionStyle: z.string(),
  /** Full validated scene plan (see scene-plan.ts). */
  scenePlan: z.unknown(),
  /** R2 keys resolved by the api before enqueue. */
  avatarKey: z.string().nullable(),
  assetKeysByScene: z.record(z.string(), z.array(z.string())),
});
export type RenderJobPayload = z.infer<typeof RenderJobPayload>;
