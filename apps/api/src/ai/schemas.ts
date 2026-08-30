import { z } from 'zod';
import { CaptionEmphasis } from '@congen/shared';

/**
 * Local AI-output schemas for calls that have no dedicated @congen/shared
 * contract (asset-query optimization, caption emphasis suggestion). Every
 * AnthropicService call is still validated against one of these before use.
 */

/** Optimized stock-search queries, keyed by scene id. */
export const AssetSearchResult = z.object({
  queries: z
    .array(
      z.object({
        sceneId: z.number().int().positive(),
        query: z.string().min(1).max(120),
        orientation: z
          .enum(['portrait', 'landscape', 'square', 'any'])
          .default('portrait'),
      }),
    )
    .min(1),
});
export type AssetSearchResult = z.infer<typeof AssetSearchResult>;

/** Suggested caption emphasis spans (wrapped so the model returns an object). */
export const CaptionEmphasisResult = z.object({
  emphasis: z.array(CaptionEmphasis).default([]),
});
export type CaptionEmphasisResult = z.infer<typeof CaptionEmphasisResult>;
