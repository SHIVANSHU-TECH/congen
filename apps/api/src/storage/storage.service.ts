import { Injectable, Logger } from '@nestjs/common';
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { R2_PREFIX } from '@congen/shared';
import { EnvService } from '../config/env.service.js';

const SIGNED_URL_TTL_SECONDS = 60 * 60; // 1 hour

/**
 * Cloudflare R2 (S3-compatible) storage. Only ever returns signed *read* URLs
 * to callers — object keys never leak to the client. Object keys are derived
 * from the shared R2_PREFIX helpers so the api and worker agree on layout.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(private readonly env: EnvService) {
    this.bucket = env.r2BucketName;
    this.client = new S3Client({
      region: 'auto',
      endpoint: env.r2Endpoint,
      credentials: {
        accessKeyId: env.r2AccessKeyId,
        secretAccessKey: env.r2SecretAccessKey,
      },
    });
  }

  // ---- key helpers (delegate to shared prefixes) ----
  avatarKey(projectId: string, filename = 'avatar.mp4'): string {
    return `${R2_PREFIX.avatar(projectId)}/${filename}`;
  }
  assetKey(projectId: string, filename: string): string {
    return `${R2_PREFIX.assets(projectId)}/${filename}`;
  }
  renderKey(projectId: string, filename: string): string {
    return `${R2_PREFIX.renders(projectId)}/${filename}`;
  }
  thumbnailKey(projectId: string, filename: string): string {
    return `${R2_PREFIX.thumbnails(projectId)}/${filename}`;
  }

  /** Upload bytes to R2. Returns the stored key. */
  async putObject(
    key: string,
    body: Uint8Array | Buffer,
    contentType: string,
  ): Promise<string> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
    this.logger.log(`Stored object ${key} (${body.byteLength} bytes)`);
    return key;
  }

  /** Fetch a remote URL and store it in R2. Returns the stored key. */
  async putFromUrl(
    url: string,
    key: string,
    fallbackContentType = 'application/octet-stream',
  ): Promise<string> {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
    }
    const contentType = res.headers.get('content-type') ?? fallbackContentType;
    const buf = Buffer.from(await res.arrayBuffer());
    return this.putObject(key, buf, contentType);
  }

  /**
   * A short-lived signed read URL for a key. Prefers R2_PUBLIC_BASE_URL when
   * configured (public bucket / custom domain) to avoid presigning overhead.
   */
  async getSignedReadUrl(
    key: string,
    ttlSeconds = SIGNED_URL_TTL_SECONDS,
  ): Promise<string> {
    const publicBase = this.env.r2PublicBaseUrl;
    if (publicBase) {
      return `${publicBase.replace(/\/$/, '')}/${key}`;
    }
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn: ttlSeconds },
    );
  }

  /** Convenience: sign a key if present, else null. */
  async signIfPresent(key: string | null | undefined): Promise<string | null> {
    if (!key) return null;
    return this.getSignedReadUrl(key);
  }
}
