/**
 * API-layer types — the exact shapes exchanged over the REST surface described
 * in `docs/api-contract.md`. Enums, Brief, Scene, Asset, QualityReport, etc. are
 * imported from `@congen/shared` (the single source of truth); the envelopes and
 * a few flattened view models below are frontend-facing projections the api
 * returns (e.g. signed `*Url` fields instead of storage keys).
 */
import type {
  Asset,
  Brief,
  JobStatus,
  ProjectStatus,
  QualityReport,
  RenderStage,
  RenderTier,
  Scene,
  ScenePlan,
  Script,
} from '@congen/shared';

export type {
  Asset,
  Brief,
  JobStatus,
  ProjectStatus,
  QualityReport,
  RenderStage,
  RenderTier,
  Scene,
  ScenePlan,
  Script,
};

// ---- Auth ------------------------------------------------------------------

export interface User {
  id: string;
  email: string;
  name?: string | null;
}

export interface CreditBalance {
  balance: number;
  reserved: number;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface MeResponse {
  user: User;
  credits: CreditBalance;
}

// ---- Projects --------------------------------------------------------------

export interface ProjectSummary {
  id: string;
  title: string;
  status: ProjectStatus;
  renderTier: RenderTier;
  thumbnailUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Avatar render view (signed url instead of storage key). */
export interface AvatarView {
  status: JobStatus;
  storageUrl?: string | null;
  durationSeconds?: number | null;
}

/**
 * Flattened render-job view returned by `GET /projects/:id/render`.
 * (The DB `RenderJob` in @congen/shared nests `progress` and exposes storage
 * keys; the api flattens + signs it for the client per the contract.)
 */
export interface RenderJobView {
  id: string;
  status: JobStatus;
  stage: RenderStage;
  stageProgress: number;
  message?: string;
  outputUrl?: string | null;
  thumbnailUrl?: string | null;
  qualityReport?: QualityReport | null;
  error?: string | null;
}

/** Full project as returned by `GET /projects/:id`. */
export interface Project extends ProjectSummary {
  brief: Brief;
  script?: Script | null;
  scenePlan?: ScenePlan | null;
  scenes: Scene[];
  assets: Asset[];
  avatarRender?: AvatarView | null;
  renderJob?: RenderJobView | null;
}

// ---- Response envelopes ----------------------------------------------------

export interface ProjectsResponse {
  projects: ProjectSummary[];
}
export interface ProjectResponse {
  project: Project;
}
export interface SceneResponse {
  scene: Scene;
}
export interface AssetsBySceneResponse {
  assetsByScene: Record<string, Asset[]>;
}
export interface AvatarResponse {
  avatarRender: AvatarView;
}
export interface RenderJobResponse {
  renderJob: RenderJobView;
}

// ---- Templates -------------------------------------------------------------

export interface Template {
  id: string;
  name: string;
  description?: string;
  thumbnailUrl?: string | null;
  contentStyle?: string;
  tone?: string;
}
export interface TemplatesResponse {
  templates: Template[];
}

// ---- Editable scene patch --------------------------------------------------

export type ScenePatch = Partial<
  Pick<
    Scene,
    | 'narration'
    | 'caption'
    | 'caption_emphasis'
    | 'visual_type'
    | 'asset_query'
    | 'layout'
    | 'motion'
    | 'sfx'
    | 'bgm_mood'
  >
>;

export type ScriptPatch = Partial<
  Pick<Script, 'title' | 'hook' | 'body' | 'cta'>
>;
