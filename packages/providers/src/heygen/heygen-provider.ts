/**
 * HeyGenProvider — AvatarProvider backed by HeyGen's Remote MCP server.
 *
 * AUTH: Remote MCP + OAuth ONLY (authMode 'mcp'). This provider NEVER uses a
 * HeyGen API key and NEVER calls raw HeyGen HTTP — all work goes through MCP
 * tools invoked with the user's own OAuth session, so usage is billed to the
 * user's existing HeyGen plan credits.
 *
 * Tool names/response shapes vary by HeyGen MCP version, so they are injected
 * via HeyGenToolMap (defaults below) and must be reconciled against live tool
 * discovery once our domain is whitelisted. Response mapping is defensive: we
 * only surface progress when the server actually reports it (never faked).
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
import type { McpConnectionManager, McpConnectionConfig } from '../mcp/connection-manager.js';

/** MCP tool names this provider depends on. Override to match live discovery. */
export interface HeyGenToolMap {
  listAvatars: string;
  listVoices: string;
  createVideo: string;
  videoStatus: string;
}

export const DEFAULT_HEYGEN_TOOLS: HeyGenToolMap = {
  listAvatars: 'list_avatars',
  listVoices: 'list_voices',
  createVideo: 'create_avatar_video',
  videoStatus: 'get_avatar_video_status',
};

export interface HeyGenProviderOptions {
  userId: string;
  manager: McpConnectionManager;
  connectionConfig: McpConnectionConfig;
  tools?: Partial<HeyGenToolMap>;
}

type Row = Record<string, unknown>;

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.length > 0 ? v : undefined;
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;

/** Pull an array of rows out of common MCP envelope shapes. */
function rows(payload: unknown, ...keys: string[]): Row[] {
  if (Array.isArray(payload)) return payload as Row[];
  if (payload && typeof payload === 'object') {
    const obj = payload as Row;
    for (const k of [...keys, 'data', 'items', 'results']) {
      if (Array.isArray(obj[k])) return obj[k] as Row[];
    }
  }
  return [];
}

export class HeyGenProvider implements AvatarProvider {
  readonly kind = 'heygen' as const;
  readonly authMode: AuthMode = 'mcp';
  private readonly userId: string;
  private readonly manager: McpConnectionManager;
  private readonly cfg: McpConnectionConfig;
  private readonly tools: HeyGenToolMap;

  constructor(opts: HeyGenProviderOptions) {
    this.userId = opts.userId;
    this.manager = opts.manager;
    this.cfg = opts.connectionConfig;
    this.tools = { ...DEFAULT_HEYGEN_TOOLS, ...opts.tools };
  }

  private call<T>(tool: string, args: Record<string, unknown>): Promise<T> {
    return this.manager.call<T>(this.userId, this.cfg, tool, args);
  }

  async getAvatars(): Promise<AvatarSummary[]> {
    const payload = await this.call<unknown>(this.tools.listAvatars, {});
    return rows(payload, 'avatars').flatMap((r) => {
      const id = str(r.avatar_id) ?? str(r.id);
      if (!id) return [];
      return [{
        id,
        name: str(r.avatar_name) ?? str(r.name) ?? id,
        previewUrl: str(r.preview_image_url) ?? str(r.preview_url),
        gender: str(r.gender),
      } satisfies AvatarSummary];
    });
  }

  async getVoices(): Promise<VoiceSummary[]> {
    const payload = await this.call<unknown>(this.tools.listVoices, {});
    return rows(payload, 'voices').flatMap((r) => {
      const id = str(r.voice_id) ?? str(r.id);
      if (!id) return [];
      return [{
        id,
        name: str(r.name) ?? str(r.voice_name) ?? id,
        language: str(r.language) ?? str(r.locale),
        gender: str(r.gender),
        previewUrl: str(r.preview_audio) ?? str(r.preview_url),
      } satisfies VoiceSummary];
    });
  }

  async generateAvatarVideo(
    input: GenerateAvatarVideoInput,
  ): Promise<{ providerJobId: string }> {
    const payload = await this.call<Row>(this.tools.createVideo, {
      script: input.script,
      avatar_id: input.avatarId,
      voice_id: input.voiceId,
      ...(input.correlationId ? { correlation_id: input.correlationId } : {}),
    });
    const jobId =
      str(payload?.video_id) ?? str(payload?.job_id) ?? str(payload?.id);
    if (!jobId) {
      throw new ProviderError('heygen', 'invalid_output', 'HeyGen did not return a video/job id');
    }
    return { providerJobId: jobId };
  }

  async getGenerationStatus(providerJobId: string): Promise<AvatarGenerationStatus> {
    const payload = await this.call<Row>(this.tools.videoStatus, {
      video_id: providerJobId,
    });
    return this.mapStatus(providerJobId, payload);
  }

  async getVideoResult(providerJobId: string): Promise<AvatarVideoResult> {
    const payload = await this.call<Row>(this.tools.videoStatus, {
      video_id: providerJobId,
    });
    const mapped = this.mapStatus(providerJobId, payload);
    if (mapped.status !== 'completed') {
      throw new ProviderError('heygen', 'provider_error', `video ${providerJobId} not completed (status: ${mapped.status})`, true);
    }
    const url = str(payload?.video_url) ?? str(payload?.url);
    if (!url) {
      throw new ProviderError('heygen', 'invalid_output', 'HeyGen completed video is missing a URL');
    }
    return {
      providerJobId,
      url,
      durationSeconds: num(payload?.duration) ?? num(payload?.duration_seconds),
    };
  }

  /** Normalize HeyGen's status vocabulary; only report progress when present. */
  private mapStatus(providerJobId: string, payload: Row): AvatarGenerationStatus {
    const raw = (str(payload?.status) ?? 'processing').toLowerCase();
    const status: AvatarGenerationStatus['status'] =
      raw === 'completed' || raw === 'success' || raw === 'done'
        ? 'completed'
        : raw === 'failed' || raw === 'error'
          ? 'failed'
          : raw === 'pending' || raw === 'waiting' || raw === 'queued'
            ? 'queued'
            : 'processing';
    const progress = num(payload?.progress);
    return {
      providerJobId,
      status,
      ...(progress !== undefined ? { progress: progress > 1 ? progress / 100 : progress } : {}),
      ...(status === 'failed' ? { error: str(payload?.error) ?? str(payload?.message) ?? 'generation failed' } : {}),
    };
  }
}
