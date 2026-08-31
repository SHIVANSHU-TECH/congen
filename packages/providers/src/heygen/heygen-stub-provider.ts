/**
 * HeyGenStubProvider — DEV-ONLY stand-in for HeyGenProvider.
 *
 * WHY THIS EXISTS: HeyGen's Remote MCP server requires our domain to be
 * whitelisted before OAuth will succeed (external blocker, see
 * docs/architecture-pivot-connected-accounts.md). Until then this stub lets us
 * build and exercise the connected-accounts UI and orchestration end-to-end.
 *
 * HARD RULES:
 *  - It refuses to run unless CONGEN_ALLOW_STUBS='1' is explicitly set, so it can
 *    NEVER be reached in production by accident.
 *  - Everything it returns is transparently marked as a stub (ids prefixed
 *    'stub-'); it does not impersonate a real HeyGen job.
 *  - It is not wired into the real generation path — the product must use the
 *    real HeyGenProvider once whitelisting lands. The product never fakes output.
 */

import type {
  AvatarProvider,
  AvatarSummary,
  VoiceSummary,
  GenerateAvatarVideoInput,
  AvatarGenerationStatus,
  AvatarVideoResult,
  AuthMode,
} from '../types.js';
import { ProviderError } from '../types.js';

export interface HeyGenStubOptions {
  /** Explicit opt-in; must be '1'. Defaults to reading CONGEN_ALLOW_STUBS. */
  allowStubs?: string;
  /** Placeholder video URL returned for completed stub jobs (required). */
  sampleVideoUrl: string;
  /** Wall-clock seconds a stub job takes to "complete". */
  completeAfterSeconds?: number;
}

export class HeyGenStubProvider implements AvatarProvider {
  readonly kind = 'heygen' as const;
  readonly authMode: AuthMode = 'mcp';
  private readonly sampleVideoUrl: string;
  private readonly completeAfter: number;
  /** providerJobId -> creation epoch ms, so status reflects real elapsed time. */
  private readonly jobs = new Map<string, number>();

  constructor(opts: HeyGenStubOptions) {
    const allow = opts.allowStubs ?? process.env.CONGEN_ALLOW_STUBS;
    if (allow !== '1') {
      throw new ProviderError(
        'heygen',
        'provider_error',
        'HeyGenStubProvider is disabled. Set CONGEN_ALLOW_STUBS=1 for local dev only.',
      );
    }
    if (!opts.sampleVideoUrl) {
      throw new ProviderError('heygen', 'provider_error', 'HeyGenStubProvider requires a sampleVideoUrl');
    }
    this.sampleVideoUrl = opts.sampleVideoUrl;
    this.completeAfter = opts.completeAfterSeconds ?? 6;
  }

  async getAvatars(): Promise<AvatarSummary[]> {
    return [
      { id: 'stub-avatar-1', name: 'Stub Presenter (Ava)', gender: 'female' },
      { id: 'stub-avatar-2', name: 'Stub Presenter (Leo)', gender: 'male' },
    ];
  }

  async getVoices(): Promise<VoiceSummary[]> {
    return [
      { id: 'stub-voice-1', name: 'Stub Voice — Warm EN', language: 'en', gender: 'female' },
      { id: 'stub-voice-2', name: 'Stub Voice — Narrator EN', language: 'en', gender: 'male' },
    ];
  }

  async generateAvatarVideo(
    _input: GenerateAvatarVideoInput,
  ): Promise<{ providerJobId: string }> {
    const providerJobId = `stub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    this.jobs.set(providerJobId, Date.now());
    return { providerJobId };
  }

  async getGenerationStatus(providerJobId: string): Promise<AvatarGenerationStatus> {
    const started = this.jobs.get(providerJobId);
    if (started === undefined) {
      throw new ProviderError('heygen', 'provider_error', `unknown stub job ${providerJobId}`);
    }
    const elapsed = (Date.now() - started) / 1000;
    const ratio = this.completeAfter <= 0 ? 1 : Math.min(1, elapsed / this.completeAfter);
    if (ratio >= 1) return { providerJobId, status: 'completed', progress: 1 };
    return { providerJobId, status: 'processing', progress: Math.round(ratio * 100) / 100 };
  }

  async getVideoResult(providerJobId: string): Promise<AvatarVideoResult> {
    const status = await this.getGenerationStatus(providerJobId);
    if (status.status !== 'completed') {
      throw new ProviderError('heygen', 'provider_error', `stub job ${providerJobId} not completed`, true);
    }
    return { providerJobId, url: this.sampleVideoUrl, durationSeconds: 15 };
  }
}
