import { Injectable, Logger } from '@nestjs/common';
import { EnvService } from '../config/env.service.js';
import {
  isValidMediaUrl,
  orientationOf,
  type AssetCandidate,
} from './types.js';

interface PixabayVideoVariant {
  url: string;
  width: number;
  height: number;
}
interface PixabayVideoHit {
  duration?: number;
  pageURL?: string;
  user?: string;
  videos: Record<string, PixabayVideoVariant>;
}
interface PixabayImageHit {
  largeImageURL?: string;
  imageWidth: number;
  imageHeight: number;
  pageURL?: string;
  user?: string;
}

const PIXABAY_BASE = 'https://pixabay.com/api';

/**
 * Pixabay stock provider (fallback when Pexels has no usable candidates).
 * Server-side API key only.
 */
@Injectable()
export class PixabayService {
  private readonly logger = new Logger(PixabayService.name);

  constructor(private readonly env: EnvService) {}

  private async request<T>(url: string): Promise<T | null> {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        this.logger.warn(`Pixabay ${res.status} for ${url}`);
        return null;
      }
      return (await res.json()) as T;
    } catch (err) {
      this.logger.warn(`Pixabay request failed: ${(err as Error).message}`);
      return null;
    }
  }

  async searchVideos(query: string, perPage = 8): Promise<AssetCandidate[]> {
    const url = `${PIXABAY_BASE}/videos/?key=${this.env.pixabayApiKey}&q=${encodeURIComponent(
      query,
    )}&per_page=${perPage}`;
    const data = await this.request<{ hits?: PixabayVideoHit[] }>(url);
    if (!data?.hits) return [];
    const out: AssetCandidate[] = [];
    for (const hit of data.hits) {
      const variant =
        hit.videos['large'] ??
        hit.videos['medium'] ??
        hit.videos['small'] ??
        Object.values(hit.videos)[0];
      if (!variant || !isValidMediaUrl(variant.url)) continue;
      out.push({
        source: 'pixabay',
        kind: 'video',
        orientation: orientationOf(variant.width, variant.height),
        sourceUrl: variant.url,
        width: variant.width,
        height: variant.height,
        durationSeconds: hit.duration ?? null,
        attribution: { author: hit.user, providerUrl: hit.pageURL },
      });
    }
    return out;
  }

  async searchImages(query: string, perPage = 8): Promise<AssetCandidate[]> {
    const url = `${PIXABAY_BASE}/?key=${this.env.pixabayApiKey}&q=${encodeURIComponent(
      query,
    )}&image_type=photo&per_page=${perPage}`;
    const data = await this.request<{ hits?: PixabayImageHit[] }>(url);
    if (!data?.hits) return [];
    const out: AssetCandidate[] = [];
    for (const hit of data.hits) {
      if (!hit.largeImageURL || !isValidMediaUrl(hit.largeImageURL)) continue;
      out.push({
        source: 'pixabay',
        kind: 'image',
        orientation: orientationOf(hit.imageWidth, hit.imageHeight),
        sourceUrl: hit.largeImageURL,
        width: hit.imageWidth,
        height: hit.imageHeight,
        durationSeconds: null,
        attribution: { author: hit.user, providerUrl: hit.pageURL },
      });
    }
    return out;
  }
}
