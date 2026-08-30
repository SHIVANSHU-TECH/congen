import { Injectable, Logger } from '@nestjs/common';
import { EnvService } from '../config/env.service.js';
import {
  isValidMediaUrl,
  orientationOf,
  type AssetCandidate,
} from './types.js';

interface PexelsVideoFile {
  quality?: string;
  width?: number;
  height?: number;
  link: string;
}
interface PexelsVideo {
  width: number;
  height: number;
  duration: number;
  url: string;
  user?: { name?: string; url?: string };
  video_files: PexelsVideoFile[];
}
interface PexelsPhoto {
  width: number;
  height: number;
  url: string;
  photographer?: string;
  photographer_url?: string;
  src: Record<string, string>;
}

const PEXELS_BASE = 'https://api.pexels.com';

/**
 * Pexels stock provider (primary source). Uses the server-side API key via the
 * Authorization header — the key is never exposed to the client.
 */
@Injectable()
export class PexelsService {
  private readonly logger = new Logger(PexelsService.name);

  constructor(private readonly env: EnvService) {}

  private async request<T>(url: string): Promise<T | null> {
    try {
      const res = await fetch(url, {
        headers: { Authorization: this.env.pexelsApiKey },
      });
      if (!res.ok) {
        this.logger.warn(`Pexels ${res.status} for ${url}`);
        return null;
      }
      return (await res.json()) as T;
    } catch (err) {
      this.logger.warn(`Pexels request failed: ${(err as Error).message}`);
      return null;
    }
  }

  async searchVideos(query: string, perPage = 8): Promise<AssetCandidate[]> {
    const url = `${PEXELS_BASE}/videos/search?query=${encodeURIComponent(
      query,
    )}&per_page=${perPage}&orientation=portrait&size=medium`;
    const data = await this.request<{ videos?: PexelsVideo[] }>(url);
    if (!data?.videos) return [];
    const out: AssetCandidate[] = [];
    for (const v of data.videos) {
      const file = this.bestVideoFile(v.video_files);
      if (!file || !isValidMediaUrl(file.link)) continue;
      const width = file.width ?? v.width;
      const height = file.height ?? v.height;
      out.push({
        source: 'pexels',
        kind: 'video',
        orientation: orientationOf(width, height),
        sourceUrl: file.link,
        width,
        height,
        durationSeconds: v.duration ?? null,
        attribution: {
          author: v.user?.name,
          authorUrl: v.user?.url,
          providerUrl: v.url,
        },
      });
    }
    return out;
  }

  async searchImages(query: string, perPage = 8): Promise<AssetCandidate[]> {
    const url = `${PEXELS_BASE}/v1/search?query=${encodeURIComponent(
      query,
    )}&per_page=${perPage}&orientation=portrait`;
    const data = await this.request<{ photos?: PexelsPhoto[] }>(url);
    if (!data?.photos) return [];
    const out: AssetCandidate[] = [];
    for (const p of data.photos) {
      const link = p.src['large2x'] ?? p.src['original'] ?? p.src['large'];
      if (!link || !isValidMediaUrl(link)) continue;
      out.push({
        source: 'pexels',
        kind: 'image',
        orientation: orientationOf(p.width, p.height),
        sourceUrl: link,
        width: p.width,
        height: p.height,
        durationSeconds: null,
        attribution: {
          author: p.photographer,
          authorUrl: p.photographer_url,
          providerUrl: p.url,
        },
      });
    }
    return out;
  }

  /** Prefer the highest-resolution HD file that is not absurdly large. */
  private bestVideoFile(files: PexelsVideoFile[]): PexelsVideoFile | null {
    const usable = files.filter((f) => f.link && (f.width ?? 0) > 0);
    if (usable.length === 0) return files[0] ?? null;
    usable.sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
    // Prefer <= 1080 wide (portrait) to avoid huge downloads; else the smallest big one.
    const capped = usable.filter((f) => (f.width ?? 0) <= 1440);
    return capped[0] ?? usable[usable.length - 1] ?? null;
  }
}
