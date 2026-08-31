/**
 * @congen/providers — server-side provider abstraction.
 *
 * SECURITY: this package is server-side ONLY. It handles per-user provider
 * credentials and MCP connections; it must never be imported into the browser
 * bundle. See docs/architecture-pivot-connected-accounts.md.
 *
 * The two providers are asymmetric by design:
 *  - Claude  → AIProvider,  authMode 'api' (per-user key) or 'managed' (platform).
 *              Subscription/claude.ai OAuth is PROHIBITED for hosted SaaS.
 *  - HeyGen  → AvatarProvider, authMode 'mcp' (Remote MCP + OAuth).
 */

import type { Brief, Script, ScenePlan, Scene } from '@congen/shared';

// ---- Provider identity -----------------------------------------------------

export type ProviderKind = 'claude' | 'heygen';
export type AuthMode = 'api' | 'managed' | 'mcp' | 'oauth' | 'agent_sdk';

export type ConnectionStatus =
  | 'not_connected'
  | 'connecting'
  | 'connected'
  | 'expired'
  | 'reauth_required'
  | 'error'
  | 'disconnected';

// ---- Credentials (decrypted, in-memory only) -------------------------------

/** Claude BYO key: the user's own Anthropic API key. */
export interface ClaudeApiCredential {
  mode: 'api';
  apiKey: string;
}

/** Claude managed: platform key, usage priced into our credits. */
export interface ClaudeManagedCredential {
  mode: 'managed';
  apiKey: string;
}

/** HeyGen MCP OAuth token set. */
export interface HeyGenMcpCredential {
  mode: 'mcp';
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number; // epoch ms
  scopes?: string[];
}

export type ProviderCredential =
  | ClaudeApiCredential
  | ClaudeManagedCredential
  | HeyGenMcpCredential;

// ---- Structured AI results -------------------------------------------------

export interface UsageStats {
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** Only meaningful for the managed tier (we bill it); 0 for BYO/user-billed. */
  costUsd: number;
  /** Version tag of the prompt that produced this usage, for A/B + regression tracking. */
  promptVersion?: string;
}

export interface AIResult<T> {
  data: T;
  usage: UsageStats;
  /** True when a schema-repair retry was needed to obtain valid output. */
  repaired: boolean;
}

// ---- AIProvider (Claude) ---------------------------------------------------

export interface GenerateScriptInput {
  brief: Brief;
}
export interface GenerateScenePlanInput {
  brief: Brief;
  script: Script;
}
export interface RegenerateSceneInput {
  brief: Brief;
  plan: ScenePlan;
  sceneId: number;
  instruction?: string;
}

export interface AIProvider {
  readonly kind: 'claude';
  readonly authMode: AuthMode;
  generateScript(input: GenerateScriptInput): Promise<AIResult<Script>>;
  generateScenePlan(input: GenerateScenePlanInput): Promise<AIResult<ScenePlan>>;
  regenerateScene(input: RegenerateSceneInput): Promise<AIResult<Scene>>;
}

// ---- AvatarProvider (HeyGen) ----------------------------------------------

export interface AvatarSummary {
  id: string;
  name: string;
  previewUrl?: string;
  gender?: string;
}
export interface VoiceSummary {
  id: string;
  name: string;
  language?: string;
  gender?: string;
  previewUrl?: string;
}
export interface GenerateAvatarVideoInput {
  script: string;
  avatarId: string;
  voiceId: string;
  /** Caller-supplied idempotency/correlation tag (e.g. projectId). */
  correlationId?: string;
}
export interface AvatarGenerationStatus {
  providerJobId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  /** 0..1 when the provider reports it; otherwise undefined (never faked). */
  progress?: number;
  error?: string;
}
export interface AvatarVideoResult {
  providerJobId: string;
  url: string;
  durationSeconds?: number;
}

export interface AvatarProvider {
  readonly kind: 'heygen';
  readonly authMode: AuthMode;
  getAvatars(): Promise<AvatarSummary[]>;
  getVoices(): Promise<VoiceSummary[]>;
  generateAvatarVideo(input: GenerateAvatarVideoInput): Promise<{ providerJobId: string }>;
  getGenerationStatus(providerJobId: string): Promise<AvatarGenerationStatus>;
  getVideoResult(providerJobId: string): Promise<AvatarVideoResult>;
}

// ---- Errors ----------------------------------------------------------------

export type ProviderErrorCode =
  | 'not_connected'
  | 'reauth_required'
  | 'expired'
  | 'rate_limited'
  | 'invalid_output'
  | 'provider_error'
  | 'not_whitelisted';

export class ProviderError extends Error {
  constructor(
    readonly provider: ProviderKind,
    readonly code: ProviderErrorCode,
    message: string,
    readonly retryable = false,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}
