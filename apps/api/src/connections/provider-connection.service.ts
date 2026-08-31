import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import {
  ClaudeProvider,
  HeyGenProvider,
  HeyGenStubProvider,
  McpConnectionManager,
  CredentialStore,
  ProviderError,
  type AIProvider,
  type AvatarProvider,
  type ProviderCredential,
  type ClaudeApiCredential,
  type ClaudeManagedCredential,
  type OAuthStore,
} from '@congen/providers';
import { Prisma } from '@prisma/client';
import type { ProviderKind, AuthMode, ConnectionStatus } from '@prisma/client';

/** Decrypted Claude credential: either the user's BYO key or the managed key. */
type ClaudeCredential = ClaudeApiCredential | ClaudeManagedCredential;
import { PrismaService } from '../prisma/prisma.service.js';
import { EnvService } from '../config/env.service.js';

/** Shape returned to the UI — NEVER includes secret material. */
export interface ConnectionView {
  provider: ProviderKind;
  authMode: AuthMode | null;
  status: ConnectionStatus;
  providerAccountId: string | null;
  updatedAt: string | null;
  /** True when the provider can currently be used for generation. */
  usable: boolean;
}

@Injectable()
export class ProviderConnectionService {
  private readonly logger = new Logger(ProviderConnectionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly env: EnvService,
    private readonly mcp: McpConnectionManager,
    private readonly credStore: CredentialStore,
  ) {}

  private static readonly PROVIDERS: ProviderKind[] = ['claude', 'heygen'];

  /** All provider connection views for a user (missing ones are 'not_connected'). */
  async listConnections(userId: string): Promise<ConnectionView[]> {
    const rows = await this.prisma.providerConnection.findMany({ where: { userId } });
    const byProvider = new Map(rows.map((r) => [r.provider, r]));
    return ProviderConnectionService.PROVIDERS.map((provider) => {
      const row = byProvider.get(provider);
      if (!row) {
        return {
          provider,
          authMode: null,
          status: 'not_connected' as ConnectionStatus,
          providerAccountId: null,
          updatedAt: null,
          usable: false,
        };
      }
      return {
        provider: row.provider,
        authMode: row.authMode,
        status: row.status,
        providerAccountId: row.providerAccountId,
        updatedAt: row.updatedAt.toISOString(),
        usable: row.status === 'connected',
      };
    });
  }

  /**
   * Connect Claude with the user's OWN Anthropic API key (authMode 'api').
   * The key is encrypted at rest and never returned. We do not perform a live
   * billed validation call here; an invalid key surfaces as REAUTH_REQUIRED on
   * first real use.
   */
  async connectClaude(userId: string, apiKey: string): Promise<ConnectionView> {
    const trimmed = apiKey.trim();
    if (!/^sk-ant-/.test(trimmed)) {
      throw new BadRequestException(
        'That does not look like an Anthropic API key (expected it to start with "sk-ant-").',
      );
    }
    const credential: ClaudeApiCredential = { mode: 'api', apiKey: trimmed };
    const encryptedCredential = this.credStore.encrypt(credential);
    const row = await this.prisma.providerConnection.upsert({
      where: { userId_provider: { userId, provider: 'claude' } },
      create: {
        userId,
        provider: 'claude',
        authMode: 'api',
        status: 'connected',
        encryptedCredential,
      },
      update: {
        authMode: 'api',
        status: 'connected',
        encryptedCredential,
        expiresAt: null,
      },
    });
    return {
      provider: 'claude',
      authMode: row.authMode,
      status: row.status,
      providerAccountId: row.providerAccountId,
      updatedAt: row.updatedAt.toISOString(),
      usable: row.status === 'connected',
    };
  }

  /** Forget a connection and wipe its stored secret. */
  async disconnect(userId: string, provider: ProviderKind): Promise<void> {
    await this.prisma.providerConnection
      .update({
        where: { userId_provider: { userId, provider } },
        data: { status: 'disconnected', encryptedCredential: null, expiresAt: null },
      })
      .catch(() => undefined);
    if (provider === 'heygen') {
      await this.mcp.disconnect(userId, 'heygen').catch(() => undefined);
    }
  }

  /**
   * Resolve a usable Claude AIProvider for this user. Prefers the user's own
   * connected key (BYO). Throws ProviderError('not_connected') when the user has
   * not connected Claude and no managed tier is configured.
   */
  async resolveClaudeProvider(userId: string): Promise<AIProvider> {
    const row = await this.prisma.providerConnection.findUnique({
      where: { userId_provider: { userId, provider: 'claude' } },
    });
    if (row?.status === 'connected' && row.encryptedCredential) {
      const cred = this.decryptClaude(row.encryptedCredential);
      return new ClaudeProvider(cred, { model: this.env.anthropicModel });
    }
    // Optional managed fallback (platform-billed) — only if explicitly configured.
    const managedKey = this.env.anthropicManagedApiKey;
    if (managedKey) {
      return new ClaudeProvider(
        { mode: 'managed', apiKey: managedKey },
        { model: this.env.anthropicModel },
      );
    }
    throw new ProviderError('claude', 'not_connected', 'Connect your Anthropic API key to continue.');
  }

  /**
   * Resolve the raw Claude auth for the structured-call layer (AnthropicService).
   * Prefers the user's BYO key; falls back to the managed platform key when
   * configured. Returns `billed:true` only for platform-billed (managed) usage.
   */
  async resolveClaudeAuth(
    userId: string,
  ): Promise<{ apiKey: string; model: string; billed: boolean }> {
    const row = await this.prisma.providerConnection.findUnique({
      where: { userId_provider: { userId, provider: 'claude' } },
    });
    if (row?.status === 'connected' && row.encryptedCredential) {
      const cred = this.decryptClaude(row.encryptedCredential);
      return { apiKey: cred.apiKey, model: this.env.anthropicModel, billed: cred.mode === 'managed' };
    }
    const managedKey = this.env.anthropicManagedApiKey;
    if (managedKey) {
      return { apiKey: managedKey, model: this.env.anthropicModel, billed: true };
    }
    throw new ProviderError('claude', 'not_connected', 'Connect your Anthropic API key to continue.');
  }

  /**
   * Resolve a usable HeyGen AvatarProvider. In dev with CONGEN_ALLOW_STUBS=1 and
   * a sample URL, returns the gated stub (until our domain is MCP-whitelisted).
   * Otherwise requires a CONNECTED HeyGen MCP session.
   */
  async resolveAvatarProvider(userId: string): Promise<AvatarProvider> {
    const row = await this.prisma.providerConnection.findUnique({
      where: { userId_provider: { userId, provider: 'heygen' } },
    });
    if (row?.status === 'connected') {
      return new HeyGenProvider({
        userId,
        manager: this.mcp,
        connectionConfig: this.heygenConnectionConfig(userId),
      });
    }
    if (this.env.allowStubs && this.env.heygenStubSampleVideoUrl) {
      this.logger.warn(`Using HeyGen STUB provider for user ${userId} (dev only).`);
      return new HeyGenStubProvider({
        allowStubs: '1',
        sampleVideoUrl: this.env.heygenStubSampleVideoUrl,
      });
    }
    throw new ProviderError('heygen', 'not_connected', 'Connect your HeyGen account to continue.');
  }

  /** Flip a connection to REAUTH_REQUIRED after a provider auth failure. */
  async markReauthRequired(userId: string, provider: ProviderKind): Promise<void> {
    await this.prisma.providerConnection
      .update({
        where: { userId_provider: { userId, provider } },
        data: { status: 'reauth_required' },
      })
      .catch(() => undefined);
  }

  private decryptClaude(bundle: string): ClaudeCredential {
    const cred = this.credStore.decrypt(bundle) as ProviderCredential;
    if (cred.mode !== 'api' && cred.mode !== 'managed') {
      throw new ProviderError('claude', 'provider_error', 'Stored Claude credential has an unexpected shape');
    }
    return cred;
  }

  private heygenConnectionConfig(userId: string) {
    // NOTE: full OAuth persistence lands with domain whitelisting. The MCP
    // connection config is assembled here so the provider is ready to wire.
    return {
      provider: 'heygen' as const,
      endpoint: this.env.heygenMcpEndpoint,
      redirectUrl: this.env.heygenOAuthRedirectUri ?? '',
      clientMetadata: {
        client_name: 'ConGen',
        redirect_uris: this.env.heygenOAuthRedirectUri
          ? [this.env.heygenOAuthRedirectUri]
          : [],
        token_endpoint_auth_method: 'client_secret_post',
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
      },
      store: this.heygenOAuthStore(userId),
      onRedirect: () => {
        throw new ProviderError('heygen', 'reauth_required', 'HeyGen authorization required');
      },
    };
  }

  /**
   * DB-backed OAuthStore for HeyGen MCP. Tokens are envelope-encrypted in
   * `encryptedCredential`; the transient PKCE verifier / state / client info
   * live in `metadata`. NOTE: this path is not exercised until our domain is
   * MCP-whitelisted; verifier storage should be tightened before production.
   */
  private heygenOAuthStore(userId: string): OAuthStore {
    const where = { userId_provider: { userId, provider: 'heygen' as const } };
    const readMeta = async (): Promise<Record<string, unknown>> => {
      const row = await this.prisma.providerConnection.findUnique({ where });
      return (row?.metadata as Record<string, unknown> | null) ?? {};
    };
    const writeMeta = async (patch: Record<string, unknown>): Promise<void> => {
      const meta = { ...(await readMeta()), ...patch } as Prisma.InputJsonValue;
      await this.prisma.providerConnection.upsert({
        where,
        create: { userId, provider: 'heygen', authMode: 'mcp', status: 'connecting', metadata: meta },
        update: { metadata: meta },
      });
    };
    const store: OAuthStore = {
      loadTokens: async () => {
        const row = await this.prisma.providerConnection.findUnique({ where });
        if (!row?.encryptedCredential) return undefined;
        const cred = this.credStore.decrypt(row.encryptedCredential);
        return cred.mode === 'mcp' ? (cred as never) : undefined;
      },
      saveTokens: async (tokens) => {
        const encryptedCredential = this.credStore.encrypt({ mode: 'mcp', ...tokens } as never);
        await this.prisma.providerConnection.upsert({
          where,
          create: { userId, provider: 'heygen', authMode: 'mcp', status: 'connected', encryptedCredential },
          update: { status: 'connected', encryptedCredential },
        });
      },
      loadClientInformation: async () =>
        ((await readMeta()).clientInfo as never) ?? undefined,
      saveClientInformation: async (info) => writeMeta({ clientInfo: info }),
      loadCodeVerifier: async () => (await readMeta()).codeVerifier as string | undefined,
      saveCodeVerifier: async (v) => writeMeta({ codeVerifier: v }),
      loadState: async () => (await readMeta()).state as string | undefined,
      saveState: async (s) => writeMeta({ state: s }),
    };
    return store;
  }
}
