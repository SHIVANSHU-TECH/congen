import type { VersionedPrompt } from './types.js';

export interface AssetSearchPromptInput {
  scenes: Array<{
    sceneId: number;
    visualType: string;
    visualPrompt: string;
    narration: string;
    currentQuery: string | null;
  }>;
}

/**
 * Asset-search prompt. Refines each scene's stock-search query into short,
 * high-recall keyword phrases that Pexels/Pixabay actually match. Output is
 * validated against the local AssetSearchResult schema.
 */
export const ASSET_SEARCH_PROMPT_V1: VersionedPrompt<AssetSearchPromptInput> = {
  version: 'asset_search.v1',
  system: [
    'You optimize stock-footage search queries for Pexels and Pixabay.',
    'For each scene you receive, produce a SHORT keyword query (2-5 words, no punctuation, no sentences) that a stock library would match to relevant, high-quality b-roll.',
    'Prefer concrete, visual nouns over abstract concepts. Prefer portrait orientation for 9:16 vertical video.',
    '',
    'Return ONLY JSON (no fences) of the shape:',
    '{ "queries": [ { "sceneId": number, "query": string, "orientation": "portrait"|"landscape"|"square"|"any" } ] }',
    'Include exactly one entry per scene you are given.',
  ].join('\n'),
  build({ scenes }: AssetSearchPromptInput): string {
    const body = scenes
      .map(
        (s) =>
          `- scene ${s.sceneId} [${s.visualType}]: visual="${s.visualPrompt}" narration="${s.narration}" currentQuery=${
            s.currentQuery ? `"${s.currentQuery}"` : 'null'
          }`,
      )
      .join('\n');
    return [
      'Optimize the stock-search query for each of these scenes:',
      body,
      '',
      'Return the JSON object only.',
    ].join('\n');
  },
};
