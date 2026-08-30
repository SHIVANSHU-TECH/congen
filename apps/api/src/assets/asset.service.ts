import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Prisma, Scene as PrismaScene } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AnthropicService } from '../ai/anthropic.service.js';
import { ProjectAccess } from '../projects/project-access.service.js';
import { PexelsService } from './pexels.service.js';
import { PixabayService } from './pixabay.service.js';
import { AvatarService } from '../avatar/avatar.service.js';
import { assetRowToShared, sceneRowToShared } from '../common/mappers.js';
import { ASSET_SEARCH_PROMPT_V1 } from '../ai/prompts/index.js';
import { AssetSearchResult } from '../ai/schemas.js';
import type { AssetCandidate } from './types.js';

/** Visual types that need a sourced stock asset, and the media kind to fetch. */
const ASSET_SCENE_KINDS: Record<string, 'video' | 'image' | undefined> = {
  broll_video: 'video',
  split: 'video',
  broll_image: 'image',
  generated_image: 'image', // AI image-gen deferred → stock still fallback in V1
};

const CANDIDATES_PER_SCENE = 6;

@Injectable()
export class AssetService {
  private readonly logger = new Logger(AssetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly anthropic: AnthropicService,
    private readonly access: ProjectAccess,
    private readonly pexels: PexelsService,
    private readonly pixabay: PixabayService,
    private readonly avatar: AvatarService,
  ) {}

  sourceInBackground(projectId: string, userId: string): void {
    void this.sourceAssets(projectId, userId).catch((err) =>
      this.logger.error(
        `Background asset sourcing failed for ${projectId}: ${(err as Error).message}`,
      ),
    );
  }

  /** Source + score + persist candidate assets for every scene that needs one. */
  async sourceAssets(projectId: string, userId: string): Promise<void> {
    await this.access.assertOwned(projectId, userId);
    const scenes = await this.prisma.scene.findMany({
      where: { projectId },
      orderBy: { sceneId: 'asc' },
    });
    const needy = scenes.filter((s) => ASSET_SCENE_KINDS[s.visualType]);
    if (needy.length === 0) {
      this.logger.log(`Project ${projectId}: no scenes require stock assets`);
      return;
    }

    const queries = await this.optimizeQueries(needy, userId, projectId);

    for (const scene of needy) {
      const kind = ASSET_SCENE_KINDS[scene.visualType]!;
      const query =
        queries.get(scene.sceneId) ??
        scene.assetQuery ??
        scene.visualPrompt.split(/\s+/).slice(0, 5).join(' ');

      let candidates = await this.search(query, kind, 'pexels');
      if (candidates.length === 0) {
        candidates = await this.search(query, kind, 'pixabay');
      }
      if (candidates.length === 0) {
        this.logger.warn(
          `No assets found for scene ${scene.sceneId} (query="${query}")`,
        );
        continue;
      }

      const sceneDuration = scene.end - scene.start;
      const ranked = candidates
        .map((c) => ({ c, score: this.score(c, sceneDuration) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, CANDIDATES_PER_SCENE);

      await this.persistCandidates(projectId, scene, ranked);
    }
    this.logger.log(`Asset sourcing complete for project ${projectId}`);
  }

  private async search(
    query: string,
    kind: 'video' | 'image',
    provider: 'pexels' | 'pixabay',
  ): Promise<AssetCandidate[]> {
    const svc = provider === 'pexels' ? this.pexels : this.pixabay;
    return kind === 'video'
      ? svc.searchVideos(query)
      : svc.searchImages(query);
  }

  /** Weighted score in [0,1]: resolution + 9:16 orientation match + duration fit. */
  private score(c: AssetCandidate, sceneDuration: number): number {
    const resolution = Math.min(1, (c.width * c.height) / (1080 * 1920));
    const orientation =
      c.orientation === 'portrait' ? 1 : c.orientation === 'square' ? 0.6 : 0.3;
    let durationFit = 1;
    if (c.kind === 'video') {
      durationFit =
        c.durationSeconds && c.durationSeconds > 0
          ? Math.min(1, c.durationSeconds / Math.max(sceneDuration, 0.1))
          : 0.5;
    }
    const score = 0.4 * resolution + 0.4 * orientation + 0.2 * durationFit;
    return Math.max(0, Math.min(1, score));
  }

  private async persistCandidates(
    projectId: string,
    scene: PrismaScene,
    ranked: Array<{ c: AssetCandidate; score: number }>,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.asset.deleteMany({
        where: { projectId, sceneId: scene.sceneId },
      });
      for (let i = 0; i < ranked.length; i++) {
        const { c, score } = ranked[i]!;
        await tx.asset.create({
          data: {
            projectId,
            sceneRowId: scene.id,
            sceneId: scene.sceneId,
            source: c.source,
            kind: c.kind,
            orientation: c.orientation,
            sourceUrl: c.sourceUrl,
            width: c.width,
            height: c.height,
            durationSeconds: c.durationSeconds,
            score,
            attribution: (c.attribution ??
              undefined) as Prisma.InputJsonValue | undefined,
            selected: i === 0, // auto-select the top candidate
          },
        });
      }
    });
  }

  /** Best-effort AI query optimization; falls back to scene.assetQuery on failure. */
  private async optimizeQueries(
    scenes: PrismaScene[],
    userId: string,
    projectId: string,
  ): Promise<Map<number, string>> {
    const map = new Map<number, string>();
    try {
      const res = await this.anthropic.generateStructured<AssetSearchResult>({
        type: 'asset_search',
        promptVersion: ASSET_SEARCH_PROMPT_V1.version,
        system: ASSET_SEARCH_PROMPT_V1.system,
        user: ASSET_SEARCH_PROMPT_V1.build({
          scenes: scenes.map((s) => ({
            sceneId: s.sceneId,
            visualType: s.visualType,
            visualPrompt: s.visualPrompt,
            narration: s.narration,
            currentQuery: s.assetQuery,
          })),
        }),
        schema: AssetSearchResult,
        userId,
        projectId,
        maxTokens: 1024,
      });
      for (const q of res.queries) map.set(q.sceneId, q.query);
    } catch (err) {
      this.logger.warn(
        `Asset query optimization failed, using scene queries: ${(err as Error).message}`,
      );
    }
    return map;
  }

  /** GET /assets — candidates grouped by plan scene id. */
  async getAssetsByScene(
    projectId: string,
    userId: string,
  ): Promise<Record<string, ReturnType<typeof assetRowToShared>[]>> {
    await this.access.assertOwned(projectId, userId);
    const assets = await this.prisma.asset.findMany({
      where: { projectId },
      orderBy: [{ sceneId: 'asc' }, { score: 'desc' }],
    });
    const grouped: Record<string, ReturnType<typeof assetRowToShared>[]> = {};
    for (const a of assets) {
      const key = String(a.sceneId ?? 0);
      (grouped[key] ??= []).push(assetRowToShared(a));
    }
    return grouped;
  }

  /** POST /assets/select — choose the asset for a scene. */
  async selectAsset(
    projectId: string,
    userId: string,
    sceneId: number,
    assetId: string,
  ) {
    await this.access.assertOwned(projectId, userId);
    const asset = await this.prisma.asset.findFirst({
      where: { id: assetId, projectId, sceneId },
    });
    if (!asset) {
      throw new NotFoundException('Asset not found for this scene');
    }
    const scene = await this.prisma.scene.findUnique({
      where: { projectId_sceneId: { projectId, sceneId } },
    });
    if (!scene) throw new NotFoundException(`Scene ${sceneId} not found`);

    await this.prisma.$transaction([
      this.prisma.asset.updateMany({
        where: { projectId, sceneId },
        data: { selected: false },
      }),
      this.prisma.asset.update({
        where: { id: assetId },
        data: { selected: true, sceneRowId: scene.id },
      }),
    ]);

    return sceneRowToShared(scene);
  }

  /** POST /assets/approve — advance to avatar_review and start avatar generation. */
  async approve(projectId: string, userId: string) {
    await this.access.assertOwned(projectId, userId);
    await this.prisma.project.update({
      where: { id: projectId },
      data: { status: 'avatar_review' },
    });
    this.avatar.generateInBackground(projectId, userId);
    return this.access.serializedFull(projectId);
  }
}
