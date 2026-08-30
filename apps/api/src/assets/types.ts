import type {
  AssetKind,
  AssetOrientation,
  AssetSource,
} from '@congen/shared';

/** A normalized stock-media candidate from any provider, pre-persistence. */
export interface AssetCandidate {
  source: AssetSource;
  kind: AssetKind;
  orientation: AssetOrientation;
  /** Direct URL to the media file (validated before storing). */
  sourceUrl: string;
  width: number;
  height: number;
  durationSeconds: number | null;
  attribution?: {
    author?: string;
    authorUrl?: string;
    providerUrl?: string;
  };
}

export function orientationOf(w: number, h: number): AssetOrientation {
  if (w > h) return 'landscape';
  if (h > w) return 'portrait';
  return 'square';
}

/** Only http(s) media URLs are ever persisted. */
export function isValidMediaUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}
