import { Injectable, Logger } from '@nestjs/common';
import { ProviderError, type AvatarProvider } from '@congen/providers';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProjectAccess } from '../projects/project-access.service.js';
import { StorageService } from '../storage/storage.service.js';
import { ProviderConnectionService } from '../connections/provider-connection.service.js';

/** Poll cadence for HeyGen render status. Bounded so a stuck job can't spin forever. */
const POLL_INTERVAL_MS = 5_000;
const MAX_POLL_ATTEMPTS = 120; // ~10 minutes

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Avatar (HeyGen) orchestration. The user's OWN connected HeyGen account does
 * the generation and is billed on their plan — we only drive it via the
 * server-side MCP provider, poll for completion, and cache the result in R2.
 *
 * Never fakes progress: status/progress come straight from the provider, and a
 * failure is surfaced (row -> failed), never masked.
 */
@Injectable()
export class AvatarService {
  private readonly logger = new Logger(AvatarService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccess,
    private readonly storage: StorageService,
    private readonly connections: ProviderConnectionService,
  ) {}

  /** Fire-and-forget entrypoint used after asset approval. Errors are logged. */
  generateInBackground(projectId: string, userId: string): void {
    void this.generateAvatar(projectId, userId).catch((err) =>
      this.logger.error(
        `Background avatar generation failed for ${projectId}: ${(err as Error).message}`,
      ),
    );
  }

  /**
   * Generate the host avatar video for a project: build the spoken script from
   * scene narration, drive the user's HeyGen account, and store the result.
   */
  async generateAvatar(projectId: string, userId: string): Promise<void> {
    const project = await this.access.assertOwned(projectId, userId);

    const scenes = await this.prisma.scene.findMany({
      where: { projectId },
      orderBy: { sceneId: 'asc' },
    });
    const script = scenes
      .map((s) => s.narration.trim())
      .filter(Boolean)
      .join('\n\n');
    if (!script) {
      this.logger.warn(`Project ${projectId}: no narration to voice; skipping avatar.`);
      return;
    }

    let provider: AvatarProvider;
    try {
      provider = await this.connections.resolveAvatarProvider(userId);
    } catch (err) {
      this.handleProviderError(userId, err);
      throw err;
    }

    // Resolve avatar/voice: project overrides first, else the provider's first.
    const avatarId = project.avatarId ?? (await this.firstAvatarId(provider));
    const voiceId = project.voiceId ?? (await this.firstVoiceId(provider));
    if (!avatarId || !voiceId) {
      throw new Error(
        'No avatar/voice available from the connected HeyGen account.',
      );
    }

    let providerJobId: string;
    try {
      ({ providerJobId } = await provider.generateAvatarVideo({
        script,
        avatarId,
        voiceId,
        correlationId: projectId,
      }));
    } catch (err) {
      this.handleProviderError(userId, err);
      throw err;
    }

    const render = await this.prisma.avatarRender.upsert({
      where: { provider_providerJobId: { provider: 'heygen', providerJobId } },
      create: { projectId, provider: 'heygen', providerJobId, status: 'processing' },
      update: { projectId, status: 'processing' },
    });

    await this.pollAndStore(provider, render.id, projectId, providerJobId, userId);
  }

  /** Poll until the provider reports terminal state, then cache or fail. */
  private async pollAndStore(
    provider: AvatarProvider,
    renderId: string,
    projectId: string,
    providerJobId: string,
    userId: string,
  ): Promise<void> {
    for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
      await sleep(POLL_INTERVAL_MS);
      let status;
      try {
        status = await provider.getGenerationStatus(providerJobId);
      } catch (err) {
        this.handleProviderError(userId, err);
        await this.markFailed(renderId, (err as Error).message);
        return;
      }

      if (status.status === 'completed') {
        await this.storeResult(provider, renderId, projectId, providerJobId, userId);
        return;
      }
      if (status.status === 'failed') {
        await this.markFailed(renderId, status.error ?? 'HeyGen reported failure');
        return;
      }
      // queued/processing → keep polling. Progress (if any) is real, never faked.
    }
    await this.markFailed(renderId, 'Avatar generation timed out while polling.');
  }

  private async storeResult(
    provider: AvatarProvider,
    renderId: string,
    projectId: string,
    providerJobId: string,
    userId: string,
  ): Promise<void> {
    let result;
    try {
      result = await provider.getVideoResult(providerJobId);
    } catch (err) {
      this.handleProviderError(userId, err);
      await this.markFailed(renderId, (err as Error).message);
      return;
    }

    if (!/^https:\/\//i.test(result.url)) {
      await this.markFailed(renderId, 'Provider returned a non-https video URL.');
      return;
    }

    const key = this.storage.avatarKey(projectId);
    await this.storage.putFromUrl(result.url, key, 'video/mp4');
    await this.prisma.avatarRender.update({
      where: { id: renderId },
      data: {
        status: 'completed',
        storageKey: key,
        durationSeconds: result.durationSeconds ?? null,
      },
    });
    this.logger.log(`Avatar render ${renderId} stored for project ${projectId}`);
  }

  private async markFailed(renderId: string, message: string): Promise<void> {
    this.logger.warn(`Avatar render ${renderId} failed: ${message}`);
    await this.prisma.avatarRender
      .update({ where: { id: renderId }, data: { status: 'failed' } })
      .catch(() => undefined);
  }

  /** Flip the HeyGen connection to REAUTH_REQUIRED on an auth failure. */
  private handleProviderError(userId: string, err: unknown): void {
    if (err instanceof ProviderError && err.code === 'reauth_required') {
      void this.connections.markReauthRequired(userId, 'heygen');
    }
  }

  private async firstAvatarId(provider: AvatarProvider): Promise<string | undefined> {
    const avatars = await provider.getAvatars().catch(() => []);
    return avatars[0]?.id;
  }

  private async firstVoiceId(provider: AvatarProvider): Promise<string | undefined> {
    const voices = await provider.getVoices().catch(() => []);
    return voices[0]?.id;
  }
}
