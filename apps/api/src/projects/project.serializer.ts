import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AvatarRender, RenderJob } from '@prisma/client';
import { StorageService } from '../storage/storage.service.js';
import {
  assetRowToShared,
  sceneRowToShared,
  scriptRowToShared,
} from '../common/mappers.js';

/** The relation set required to build a full Project response. */
export const PROJECT_FULL_INCLUDE = {
  scripts: { orderBy: { version: 'desc' }, take: 1 },
  scenes: { orderBy: { sceneId: 'asc' } },
  assets: { orderBy: { score: 'desc' } },
  avatarRenders: { orderBy: { createdAt: 'desc' }, take: 1 },
  renderJobs: { orderBy: { createdAt: 'desc' }, take: 1 },
} satisfies Prisma.ProjectInclude;

export type FullProject = Prisma.ProjectGetPayload<{
  include: typeof PROJECT_FULL_INCLUDE;
}>;

export interface AvatarView {
  id: string;
  status: string;
  storageUrl: string | null;
  durationSeconds: number | null;
}

export interface RenderJobView {
  id: string;
  status: string;
  stage: string | null;
  stageProgress: number;
  message: string | null;
  outputUrl: string | null;
  thumbnailUrl: string | null;
  qualityReport: unknown;
  error: string | null;
}

/**
 * Converts Prisma rows into the wire contract. All R2 object keys are turned
 * into short-lived signed `*Url` fields here — raw keys never leave the api.
 */
@Injectable()
export class ProjectSerializer {
  constructor(private readonly storage: StorageService) {}

  async toSummary(project: FullProject) {
    const latestJob = project.renderJobs[0];
    const thumbnailUrl = await this.storage.signIfPresent(
      latestJob?.thumbnailKey,
    );
    return {
      id: project.id,
      title: project.title,
      status: project.status,
      renderTier: project.renderTier,
      thumbnailUrl,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    };
  }

  async toFull(project: FullProject) {
    const summary = await this.toSummary(project);
    const script = project.scripts[0]
      ? scriptRowToShared(project.scripts[0])
      : null;
    const avatar = project.avatarRenders[0]
      ? await this.toAvatarView(project.avatarRenders[0])
      : null;
    const renderJob = project.renderJobs[0]
      ? await this.toRenderJobView(project.renderJobs[0])
      : null;

    return {
      ...summary,
      brief: project.brief,
      captionStyle: project.captionStyle,
      script,
      scenePlan: project.scenePlan,
      scenes: project.scenes.map(sceneRowToShared),
      assets: project.assets.map(assetRowToShared),
      avatarRender: avatar,
      renderJob,
    };
  }

  async toAvatarView(row: AvatarRender): Promise<AvatarView> {
    return {
      id: row.id,
      status: row.status,
      storageUrl: await this.storage.signIfPresent(row.storageKey),
      durationSeconds: row.durationSeconds,
    };
  }

  async toRenderJobView(row: RenderJob): Promise<RenderJobView> {
    return {
      id: row.id,
      status: row.status,
      stage: row.stage,
      stageProgress: row.stageProgress,
      message: row.message,
      outputUrl: await this.storage.signIfPresent(row.outputKey),
      thumbnailUrl: await this.storage.signIfPresent(row.thumbnailKey),
      qualityReport: row.qualityReport ?? null,
      error: row.error,
    };
  }
}
