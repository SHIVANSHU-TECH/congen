/**
 * MCP connection manager — owns the lifecycle of per-user remote MCP sessions.
 *
 * SERVER-SIDE ONLY. Keeps at most one live Client per session key
 * (`${userId}:${provider}`), lazily (re)connecting and discovering tools. On an
 * OAuth failure it evicts the cached session and rethrows ProviderError
 * 'reauth_required' so the API layer can flip the ProviderConnection to
 * REAUTH_REQUIRED and prompt the user to reconnect.
 */

import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { connectMcp, callTool, type McpSession } from './client.js';
import { McpOAuthProvider, type OAuthStore } from './auth-manager.js';
import type { OAuthClientMetadata } from '@modelcontextprotocol/sdk/shared/auth.js';
import { ProviderError, type ProviderKind } from '../types.js';

export interface McpConnectionConfig {
  provider: ProviderKind;
  /** Remote MCP endpoint, e.g. https://mcp.heygen.com/mcp/v1/ (configurable). */
  endpoint: string;
  redirectUrl: string;
  clientMetadata: OAuthClientMetadata;
  /** Per-user encrypted persistence for this provider's OAuth material. */
  store: OAuthStore;
  /** Captures the browser authorization redirect when interactive auth is needed. */
  onRedirect: (url: URL) => void | Promise<void>;
  /** Resume a prior MCP session id when available. */
  sessionId?: string;
}

export class McpConnectionManager {
  private readonly sessions = new Map<string, McpSession>();

  private key(userId: string, provider: ProviderKind): string {
    return `${userId}:${provider}`;
  }

  /** Ensure a live, tool-discovered MCP session for this user + provider. */
  async connect(userId: string, cfg: McpConnectionConfig): Promise<McpSession> {
    const k = this.key(userId, cfg.provider);
    const cached = this.sessions.get(k);
    if (cached) return cached;

    const authProvider = new McpOAuthProvider({
      redirectUrl: cfg.redirectUrl,
      clientMetadata: cfg.clientMetadata,
      store: cfg.store,
      onRedirect: cfg.onRedirect,
    });
    const session = await connectMcp({
      provider: cfg.provider,
      endpoint: cfg.endpoint,
      authProvider,
      sessionId: cfg.sessionId,
    });
    this.sessions.set(k, session);
    return session;
  }

  /** True when a tool with this name is advertised by the connected server. */
  hasTool(userId: string, provider: ProviderKind, name: string): boolean {
    return this.sessions.get(this.key(userId, provider))?.toolNames.includes(name) ?? false;
  }

  /**
   * Run an operation against the live client. On a reauth error, the cached
   * session is evicted so the next call reconnects (and re-triggers OAuth).
   */
  async withClient<T>(
    userId: string,
    cfg: McpConnectionConfig,
    fn: (client: Client, session: McpSession) => Promise<T>,
  ): Promise<T> {
    const session = await this.connect(userId, cfg);
    try {
      return await fn(session.client, session);
    } catch (err) {
      if (err instanceof ProviderError && err.code === 'reauth_required') {
        await this.disconnect(userId, cfg.provider);
      }
      throw err;
    }
  }

  /** Convenience: call a single MCP tool through the managed session. */
  async call<T = unknown>(
    userId: string,
    cfg: McpConnectionConfig,
    toolName: string,
    args: Record<string, unknown>,
  ): Promise<T> {
    return this.withClient(userId, cfg, (client) =>
      callTool<T>(cfg.provider, client, toolName, args),
    );
  }

  /** Tear down and forget a session (e.g. on disconnect or reauth). */
  async disconnect(userId: string, provider: ProviderKind): Promise<void> {
    const k = this.key(userId, provider);
    const session = this.sessions.get(k);
    this.sessions.delete(k);
    if (session) {
      try {
        await session.client.close();
      } catch {
        /* best-effort */
      }
    }
  }

  /** Close every live session (graceful shutdown). */
  async closeAll(): Promise<void> {
    const all = [...this.sessions.values()];
    this.sessions.clear();
    await Promise.all(
      all.map((s) => s.client.close().catch(() => undefined)),
    );
  }
}
