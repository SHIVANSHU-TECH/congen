import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from './env.schema.js';

/**
 * Thin, fully-typed accessor over the validated environment. Inject this
 * instead of the raw ConfigService so call sites get compile-time safety and
 * never touch `process.env` directly.
 */
@Injectable()
export class EnvService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  private get<K extends keyof Env>(key: K): Env[K] {
    return this.config.get(key, { infer: true }) as Env[K];
  }

  get nodeEnv(): Env['NODE_ENV'] {
    return this.get('NODE_ENV');
  }

  /** 32-byte envelope key material for per-user credential encryption. */
  get credEncKey(): string {
    return this.get('CRED_ENC_KEY');
  }

  /** Platform-billed Claude key for the managed tier; undefined ⇒ BYO-only. */
  get anthropicManagedApiKey(): string | undefined {
    return this.get('ANTHROPIC_MANAGED_API_KEY');
  }
  get anthropicModel(): string {
    return this.get('ANTHROPIC_MODEL');
  }

  get heygenMcpEndpoint(): string {
    return this.get('HEYGEN_MCP_ENDPOINT');
  }
  get heygenOAuthClientId(): string | undefined {
    return this.get('HEYGEN_OAUTH_CLIENT_ID');
  }
  get heygenOAuthClientSecret(): string | undefined {
    return this.get('HEYGEN_OAUTH_CLIENT_SECRET');
  }
  get heygenOAuthRedirectUri(): string | undefined {
    return this.get('HEYGEN_OAUTH_REDIRECT_URI');
  }
  /** True only when HeyGen OAuth is fully configured (client id + redirect). */
  get heygenOAuthConfigured(): boolean {
    return Boolean(this.heygenOAuthClientId && this.heygenOAuthRedirectUri);
  }
  get allowStubs(): boolean {
    return this.get('CONGEN_ALLOW_STUBS') === '1';
  }
  get heygenStubSampleVideoUrl(): string | undefined {
    return this.get('HEYGEN_STUB_SAMPLE_VIDEO_URL');
  }

  get pexelsApiKey(): string {
    return this.get('PEXELS_API_KEY');
  }
  get pixabayApiKey(): string {
    return this.get('PIXABAY_API_KEY');
  }

  get databaseUrl(): string {
    return this.get('DATABASE_URL');
  }
  get redisUrl(): string {
    return this.get('REDIS_URL');
  }

  get r2AccountId(): string {
    return this.get('R2_ACCOUNT_ID');
  }
  get r2AccessKeyId(): string {
    return this.get('R2_ACCESS_KEY_ID');
  }
  get r2SecretAccessKey(): string {
    return this.get('R2_SECRET_ACCESS_KEY');
  }
  get r2BucketName(): string {
    return this.get('R2_BUCKET_NAME');
  }
  get r2Endpoint(): string {
    return this.get('R2_ENDPOINT');
  }
  get r2PublicBaseUrl(): string | undefined {
    return this.get('R2_PUBLIC_BASE_URL');
  }

  get jwtSecret(): string {
    return this.get('JWT_SECRET');
  }
  get jwtExpiresIn(): string {
    return this.get('JWT_EXPIRES_IN');
  }

  get apiPort(): number {
    return this.get('API_PORT');
  }
  get corsOrigins(): string[] {
    return this.get('API_CORS_ORIGINS')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
  }

  get creditsStandardRender(): number {
    return this.get('CREDITS_STANDARD_RENDER');
  }
  get creditsPremiumRender(): number {
    return this.get('CREDITS_PREMIUM_RENDER');
  }
  get creditsSignupGrant(): number {
    return this.get('CREDITS_SIGNUP_GRANT');
  }
}
