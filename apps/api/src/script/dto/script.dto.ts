import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { z } from 'zod';
import {
  BgmMood,
  CaptionEmphasis,
  Layout,
  Motion,
  Sfx,
  VisualType,
} from '@congen/shared';

/** PATCH /projects/:id/script body. */
export class UpdateScriptDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  hook?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  body?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  cta?: string;
}

/**
 * PATCH /projects/:id/scenes/:sceneId body. Zod (not class-validator) because
 * it mirrors the snake_case @congen/shared Scene vocabulary, including the
 * nested caption_emphasis array. The merged scene is re-validated against the
 * full shared `Scene` schema in the service.
 */
export const SceneUpdateSchema = z
  .object({
    narration: z.string().min(1),
    caption: z.string().min(1),
    caption_emphasis: z.array(CaptionEmphasis),
    visual_type: VisualType,
    visual_prompt: z.string().min(1),
    asset_query: z.string().min(1).nullable(),
    layout: Layout,
    motion: Motion,
    sfx: Sfx,
    bgm_mood: BgmMood,
  })
  .partial();
export type SceneUpdateInput = z.infer<typeof SceneUpdateSchema>;
