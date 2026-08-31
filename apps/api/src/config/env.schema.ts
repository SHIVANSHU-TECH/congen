import { z } from 'zod';

/**
 * Zod-validated environment schema. Bootstrap fails fast (see ConfigModule
 * `validate`) if a required variable is missing or malformed. Only server-side
 * secrets live here — none of these are ever exposed to the client.
 */
export const EnvSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),

  // ---- Per-user credential encryption (envelope key) ----
  // 32-byte master key (hex64 or base64). REQUIRED: without it we cannot
  // encrypt/decrypt the per-user provider credentials stored in the DB.
  CRED_ENC_KEY: z.string().min(1),

  // ---- Claude (AIProvider) ----
  // Connected-accounts model: users bring their OWN Anthropic API key
  // (authMode 'api'), stored encrypted per user — NOT read from env.
  // The env key below is OPTIONAL and only powers the managed tier
  // (platform-billed usage priced into our credits). Claude subscription
  // OAuth is intentionally unsupported — see the architecture report.
  ANTHROPIC_MANAGED_API_KEY: z.string().min(1).optional(),
  ANTHROPIC_MODEL: z.string().min(1).default('claude-sonnet-5'),

  // ---- Avatar & voice (HeyGen) ----
  // PRIMARY integration is Remote MCP + OAuth using the user's OWN HeyGen
  // account credits. No HEYGEN_API_KEY is required or used in MCP mode.
  HEYGEN_MCP_ENDPOINT: z
    .string()
    .url()
    .default('https://mcp.heygen.com/mcp/v1/'),
  // OAuth client registration for the HeyGen MCP server. OPTIONAL until our
  // domain is whitelisted; when unset, HeyGen connect flows are disabled and
  // (in dev only) the gated stub provider can stand in.
  HEYGEN_OAUTH_CLIENT_ID: z.string().min(1).optional(),
  HEYGEN_OAUTH_CLIENT_SECRET: z.string().min(1).optional(),
  HEYGEN_OAUTH_REDIRECT_URI: z.string().url().optional(),
  // Dev-only escape hatch to allow the HeyGen stub provider ('1' enables).
  CONGEN_ALLOW_STUBS: z.enum(['0', '1']).default('0'),
  HEYGEN_STUB_SAMPLE_VIDEO_URL: z.string().url().optional(),

  // ---- Stock media ----
  PEXELS_API_KEY: z.string().min(1),
  PIXABAY_API_KEY: z.string().min(1),

  // ---- Database / Redis ----
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),

  // ---- Cloudflare R2 (S3-compatible) ----
  R2_ACCOUNT_ID: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET_NAME: z.string().min(1).default('congen-media'),
  R2_ENDPOINT: z.string().url(),
  R2_PUBLIC_BASE_URL: z.string().url().optional(),

  // ---- Auth ----
  JWT_SECRET: z.string().min(1),
  JWT_EXPIRES_IN: z.string().min(1).default('7d'),

  // ---- API server ----
  API_PORT: z.coerce.number().int().positive().default(4000),
  API_CORS_ORIGINS: z.string().default('http://localhost:3000'),

  // ---- Credits (configurable pricing — never hardcode) ----
  CREDITS_STANDARD_RENDER: z.coerce.number().int().nonnegative().default(1),
  CREDITS_PREMIUM_RENDER: z.coerce.number().int().nonnegative().default(4),
  CREDITS_SIGNUP_GRANT: z.coerce.number().int().nonnegative().default(10),
});

export type Env = z.infer<typeof EnvSchema>;

/**
 * `validate` hook for @nestjs/config. Throws a readable error listing every
 * failed variable so misconfiguration is obvious at boot.
 */
export function validateEnv(config: Record<string, unknown>): Env {
  const parsed = EnvSchema.safeParse(config);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}
