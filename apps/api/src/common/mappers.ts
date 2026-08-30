import type {
  Asset as PrismaAsset,
  Scene as PrismaScene,
  Script as PrismaScript,
} from '@prisma/client';
import type {
  Asset as SharedAsset,
  CaptionEmphasis,
  Scene as SharedScene,
  Script as SharedScript,
} from '@congen/shared';

/**
 * Row -> API-shape mappers. The DB stores camelCase columns; the wire contract
 * (@congen/shared) uses the snake_case scene vocabulary. These functions are
 * the single translation layer between the two.
 */

export function sceneRowToShared(row: PrismaScene): SharedScene {
  return {
    id: row.sceneId,
    start: row.start,
    end: row.end,
    narration: row.narration,
    visual_type: row.visualType as SharedScene['visual_type'],
    visual_prompt: row.visualPrompt,
    asset_query: row.assetQuery,
    caption: row.caption,
    caption_emphasis: (row.captionEmphasis as CaptionEmphasis[]) ?? [],
    layout: row.layout as SharedScene['layout'],
    motion: row.motion as SharedScene['motion'],
    sfx: row.sfx as SharedScene['sfx'],
    bgm_mood: row.bgmMood as SharedScene['bgm_mood'],
  };
}

export function assetRowToShared(row: PrismaAsset): SharedAsset {
  return {
    id: row.id,
    sceneId: row.sceneId ?? 0,
    source: row.source as SharedAsset['source'],
    kind: row.kind as SharedAsset['kind'],
    orientation: row.orientation as SharedAsset['orientation'],
    sourceUrl: row.sourceUrl,
    storageKey: row.storageKey,
    width: row.width,
    height: row.height,
    durationSeconds: row.durationSeconds,
    score: row.score,
    attribution:
      (row.attribution as SharedAsset['attribution']) ?? undefined,
  };
}

export function scriptRowToShared(row: PrismaScript): SharedScript {
  return {
    title: row.title,
    hook: row.hook,
    body: row.body,
    cta: row.cta,
    estimatedDurationSeconds: row.estimatedDurationSeconds,
    wordCount: row.wordCount,
  };
}
