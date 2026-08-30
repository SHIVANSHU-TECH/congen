/** Versioned prompt registry — the single place prompts are defined + exported. */
export * from './types.js';
export { SCRIPT_PROMPT_V1 } from './script.prompt.js';
export {
  SCENE_PLAN_PROMPT_V1,
  type ScenePlanPromptInput,
} from './scene-plan.prompt.js';
export {
  ASSET_SEARCH_PROMPT_V1,
  type AssetSearchPromptInput,
} from './asset-search.prompt.js';
export {
  CAPTION_EMPHASIS_PROMPT_V1,
  type CaptionEmphasisPromptInput,
} from './caption-emphasis.prompt.js';
