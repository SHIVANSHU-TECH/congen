import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  Brief,
  Scene as SharedSceneSchema,
  ScenePlan,
  Script as ScriptSchema,
  type ScenePlan as ScenePlanType,
  type Script as ScriptType,
} from '@congen/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { AnthropicService } from '../ai/anthropic.service.js';
import { ProjectAccess } from '../projects/project-access.service.js';
import { AssetService } from '../assets/asset.service.js';
import { parseWithZod } from '../common/zod.util.js';
import { sceneRowToShared } from '../common/mappers.js';
import {
  SCRIPT_PROMPT_V1,
  SCENE_PLAN_PROMPT_V1,
  CAPTION_EMPHASIS_PROMPT_V1,
} from '../ai/prompts/index.js';
import { CaptionEmphasisResult } from '../ai/schemas.js';
import { SceneUpdateSchema, type UpdateScriptDto } from './dto/script.dto.js';

const WORDS_PER_SECOND = 2.6;

@Injectable()
export class ScriptService {
  private readonly logger = new Logger(ScriptService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly anthropic: AnthropicService,
    private readonly access: ProjectAccess,
    private readonly assets: AssetService,
  ) {}

  private wordCount(...parts: string[]): number {
    return parts
      .join(' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
  }

  /** Generate script -> scene plan -> persist Script + Scene rows. Fire-and-forget safe. */
  async generateForProject(projectId: string, userId: string): Promise<void> {
    const project = await this.access.assertOwned(projectId, userId);
    const brief = Brief.parse(project.brief);

    const script = await this.anthropic.generateStructured<ScriptType>({
      type: 'script',
      promptVersion: SCRIPT_PROMPT_V1.version,
      system: SCRIPT_PROMPT_V1.system,
      user: SCRIPT_PROMPT_V1.build(brief),
      schema: ScriptSchema,
      userId,
      projectId,
    });

    const plan = await this.anthropic.generateStructured<ScenePlanType>({
      type: 'scene_plan',
      promptVersion: SCENE_PLAN_PROMPT_V1.version,
      system: SCENE_PLAN_PROMPT_V1.system,
      user: SCENE_PLAN_PROMPT_V1.build({ brief, script }),
      schema: ScenePlan,
      userId,
      projectId,
      maxTokens: 8192,
    });

    await this.prisma.$transaction(async (tx) => {
      const last = await tx.script.findFirst({
        where: { projectId },
        orderBy: { version: 'desc' },
      });
      const version = (last?.version ?? 0) + 1;
      await tx.script.create({
        data: {
          projectId,
          version,
          title: script.title,
          hook: script.hook,
          body: script.body,
          cta: script.cta,
          estimatedDurationSeconds: script.estimatedDurationSeconds,
          wordCount: script.wordCount,
        },
      });
      await this.replaceScenes(tx, projectId, plan);
      await tx.project.update({
        where: { id: projectId },
        data: {
          title: plan.title || script.title,
          scenePlan: plan as unknown as Prisma.InputJsonValue,
          status: 'script_review',
        },
      });
    });
    this.logger.log(`Generated script + scene plan for project ${projectId}`);
  }

  /** Fire-and-forget wrapper used when a project is created. */
  generateInBackground(projectId: string, userId: string): void {
    void this.generateForProject(projectId, userId).catch(async (err) => {
      this.logger.error(
        `Background script generation failed for ${projectId}: ${(err as Error).message}`,
      );
      await this.prisma.project
        .update({ where: { id: projectId }, data: { status: 'failed' } })
        .catch(() => undefined);
    });
  }

  private async replaceScenes(
    tx: Prisma.TransactionClient,
    projectId: string,
    plan: ScenePlanType,
  ): Promise<void> {
    await tx.scene.deleteMany({ where: { projectId } });
    await tx.scene.createMany({
      data: plan.scenes.map((s) => ({
        projectId,
        sceneId: s.id,
        start: s.start,
        end: s.end,
        narration: s.narration,
        visualType: s.visual_type,
        visualPrompt: s.visual_prompt,
        assetQuery: s.asset_query,
        caption: s.caption,
        captionEmphasis: s.caption_emphasis as unknown as Prisma.InputJsonValue,
        layout: s.layout,
        motion: s.motion,
        sfx: s.sfx,
        bgmMood: s.bgm_mood,
      })),
    });
  }

  /** PATCH /script — manual edit; re-derives the scene plan if body changed. */
  async editScript(projectId: string, userId: string, dto: UpdateScriptDto) {
    await this.access.assertOwned(projectId, userId);
    const brief = Brief.parse((await this.access.full(projectId)).brief);
    const latest = await this.prisma.script.findFirst({
      where: { projectId },
      orderBy: { version: 'desc' },
    });
    if (!latest) {
      throw new NotFoundException('No script to edit; generate one first');
    }

    const merged: ScriptType = {
      title: dto.title ?? latest.title,
      hook: dto.hook ?? latest.hook,
      body: dto.body ?? latest.body,
      cta: dto.cta ?? latest.cta,
      estimatedDurationSeconds: latest.estimatedDurationSeconds,
      wordCount: latest.wordCount,
    };
    merged.wordCount = this.wordCount(merged.hook, merged.body, merged.cta);
    merged.estimatedDurationSeconds =
      Math.round((merged.wordCount / WORDS_PER_SECOND) * 10) / 10;

    const bodyChanged = dto.body !== undefined && dto.body !== latest.body;

    const plan = bodyChanged
      ? await this.anthropic.generateStructured<ScenePlanType>({
          type: 'scene_plan',
          promptVersion: SCENE_PLAN_PROMPT_V1.version,
          system: SCENE_PLAN_PROMPT_V1.system,
          user: SCENE_PLAN_PROMPT_V1.build({ brief, script: merged }),
          schema: ScenePlan,
          userId,
          projectId,
          maxTokens: 8192,
        })
      : null;

    await this.prisma.$transaction(async (tx) => {
      await tx.script.create({
        data: {
          projectId,
          version: latest.version + 1,
          title: merged.title,
          hook: merged.hook,
          body: merged.body,
          cta: merged.cta,
          estimatedDurationSeconds: merged.estimatedDurationSeconds,
          wordCount: merged.wordCount,
        },
      });
      if (plan) {
        await this.replaceScenes(tx, projectId, plan);
      }
      await tx.project.update({
        where: { id: projectId },
        data: {
          title: dto.title ?? undefined,
          ...(plan
            ? { scenePlan: plan as unknown as Prisma.InputJsonValue }
            : {}),
        },
      });
    });

    return this.access.serializedFull(projectId);
  }

  /** PATCH /scenes/:sceneId — edit one scene, validated against shared Scene. */
  async editScene(
    projectId: string,
    userId: string,
    sceneId: number,
    body: unknown,
  ) {
    await this.access.assertOwned(projectId, userId);
    const row = await this.prisma.scene.findUnique({
      where: { projectId_sceneId: { projectId, sceneId } },
    });
    if (!row) throw new NotFoundException(`Scene ${sceneId} not found`);

    const patch = parseWithZod(SceneUpdateSchema, body);
    const current = sceneRowToShared(row);
    const caption = patch.caption ?? current.caption;
    const captionChanged =
      patch.caption !== undefined && patch.caption !== current.caption;

    let emphasis = patch.caption_emphasis ?? current.caption_emphasis;
    if (captionChanged && patch.caption_emphasis === undefined) {
      emphasis = await this.suggestEmphasis(caption, userId, projectId);
    }
    // Guarantee the shared Scene refinement (emphasis substrings) holds.
    emphasis = emphasis.filter((e) =>
      caption.toLowerCase().includes(e.text.toLowerCase()),
    );

    const mergedScene = {
      ...current,
      narration: patch.narration ?? current.narration,
      caption,
      caption_emphasis: emphasis,
      visual_type: patch.visual_type ?? current.visual_type,
      visual_prompt: patch.visual_prompt ?? current.visual_prompt,
      asset_query:
        patch.asset_query !== undefined
          ? patch.asset_query
          : current.asset_query,
      layout: patch.layout ?? current.layout,
      motion: patch.motion ?? current.motion,
      sfx: patch.sfx ?? current.sfx,
      bgm_mood: patch.bgm_mood ?? current.bgm_mood,
    };

    const validated = parseWithZod(SharedSceneSchema, mergedScene);

    await this.prisma.$transaction(async (tx) => {
      await tx.scene.update({
        where: { id: row.id },
        data: {
          narration: validated.narration,
          caption: validated.caption,
          captionEmphasis:
            validated.caption_emphasis as unknown as Prisma.InputJsonValue,
          visualType: validated.visual_type,
          visualPrompt: validated.visual_prompt,
          assetQuery: validated.asset_query,
          layout: validated.layout,
          motion: validated.motion,
          sfx: validated.sfx,
          bgmMood: validated.bgm_mood,
        },
      });
      await this.syncScenePlanScene(tx, projectId, validated);
    });

    return validated;
  }

  /** Best-effort AI caption-emphasis suggestion; never throws into the request. */
  private async suggestEmphasis(
    caption: string,
    userId: string,
    projectId: string,
  ) {
    try {
      const res = await this.anthropic.generateStructured<CaptionEmphasisResult>(
        {
          type: 'caption_emphasis',
          promptVersion: CAPTION_EMPHASIS_PROMPT_V1.version,
          system: CAPTION_EMPHASIS_PROMPT_V1.system,
          user: CAPTION_EMPHASIS_PROMPT_V1.build({ caption }),
          schema: CaptionEmphasisResult,
          userId,
          projectId,
          maxTokens: 512,
        },
      );
      return res.emphasis;
    } catch (err) {
      this.logger.warn(
        `Caption emphasis suggestion failed: ${(err as Error).message}`,
      );
      return [];
    }
  }

  /** Keep the Project.scenePlan JSON snapshot in sync after a scene edit. */
  private async syncScenePlanScene(
    tx: Prisma.TransactionClient,
    projectId: string,
    scene: ReturnType<typeof sceneRowToShared>,
  ): Promise<void> {
    const project = await tx.project.findUnique({ where: { id: projectId } });
    if (!project?.scenePlan) return;
    const parsed = ScenePlan.safeParse(project.scenePlan);
    if (!parsed.success) return;
    const plan = parsed.data;
    plan.scenes = plan.scenes.map((s) => (s.id === scene.id ? scene : s));
    await tx.project.update({
      where: { id: projectId },
      data: { scenePlan: plan as unknown as Prisma.InputJsonValue },
    });
  }

  /** POST /script/approve — advance to assets_review and source assets. */
  async approve(projectId: string, userId: string) {
    await this.access.assertOwned(projectId, userId);
    await this.prisma.project.update({
      where: { id: projectId },
      data: { status: 'assets_review' },
    });
    this.assets.sourceInBackground(projectId, userId);
    return this.access.serializedFull(projectId);
  }
}
