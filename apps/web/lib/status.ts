import type { ProjectStatus } from './types';

export type StepId = 'brief' | 'script' | 'visuals' | 'avatar' | 'compose' | 'review';

export interface StepDef {
  id: StepId;
  label: string;
  /** One-line description shown in the wizard header. */
  hint: string;
}

/** The 6-step guided create flow. */
export const STEPS: StepDef[] = [
  { id: 'brief', label: 'Brief', hint: 'Tell us what to make' },
  { id: 'script', label: 'Script', hint: 'Review the AI script & scene plan' },
  { id: 'visuals', label: 'Visuals', hint: 'Pick the b-roll for each scene' },
  { id: 'avatar', label: 'Avatar', hint: 'Generate your talking-head clip' },
  { id: 'compose', label: 'Compose', hint: 'Confirm tier & start the render' },
  { id: 'review', label: 'Review', hint: 'Your finished reel' },
];

export const STEP_INDEX: Record<StepId, number> = {
  brief: 0,
  script: 1,
  visuals: 2,
  avatar: 3,
  compose: 4,
  review: 5,
};

/**
 * Which step a project's status maps to. `avatar_review` covers both the Avatar
 * checkpoint and the Compose (start render) step — the wizard lets the user move
 * from Avatar → Compose once the avatar is approved.
 */
export function stepForStatus(status: ProjectStatus): StepId {
  switch (status) {
    case 'draft':
      return 'brief';
    case 'script_review':
      return 'script';
    case 'assets_review':
      return 'visuals';
    case 'avatar_review':
      return 'avatar';
    case 'rendering':
      return 'review';
    case 'completed':
      return 'review';
    case 'failed':
      return 'review';
    default:
      return 'brief';
  }
}

/** Highest step index the user may navigate to for a given status. */
export function maxReachableStep(status: ProjectStatus): number {
  switch (status) {
    case 'draft':
      return STEP_INDEX.brief;
    case 'script_review':
      return STEP_INDEX.script;
    case 'assets_review':
      return STEP_INDEX.visuals;
    case 'avatar_review':
      return STEP_INDEX.compose; // avatar + compose share this status
    case 'rendering':
    case 'completed':
    case 'failed':
      return STEP_INDEX.review;
    default:
      return 0;
  }
}

interface StatusMeta {
  label: string;
  /** Tailwind tone key for Badge. */
  tone: 'neutral' | 'accent' | 'gold' | 'success' | 'warn' | 'danger' | 'info';
}

export const PROJECT_STATUS_META: Record<ProjectStatus, StatusMeta> = {
  draft: { label: 'Draft', tone: 'neutral' },
  script_review: { label: 'Script review', tone: 'info' },
  assets_review: { label: 'Assets review', tone: 'info' },
  avatar_review: { label: 'Avatar review', tone: 'accent' },
  rendering: { label: 'Rendering', tone: 'warn' },
  completed: { label: 'Completed', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
};

export const DURATION_OPTIONS = [15, 30, 45, 60] as const;
