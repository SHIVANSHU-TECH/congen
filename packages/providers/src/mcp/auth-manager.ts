/**
 * MCP OAuth client provider — bridges @modelcontextprotocol/sdk's OAuth flow to
 * OUR per-user credential persistence.
 *
 * SERVER-SIDE ONLY. Implements the SDK's OAuthClientProvider against an injected
 * `OAuthStore` port so this package stays free of Prisma/DB concerns — apps/api
 * supplies a store backed by ProviderConnection + CredentialStore.
 *
 * Security invariants:
 *  - Tokens/verifier/state live only in the injected store (encrypted at rest).
 *  - The authorization redirect URL is handed to `onRedirect` (never auto-opened
 *    server-side); the browser performs the redirect. PKCE is enforced by the SDK.
 */

import type {
  OAuthClientProvider,
} from '@modelcontextprotocol/sdk/client/auth.js';
import type {
  OAuthTokens,
  OAuthClientMetadata,
  OAuthClientInformationMixed,
} from '@modelcontextprotocol/sdk/shared/auth.js';
import { randomBytes } from 'node:crypto';

/**
 * Persistence port for a single (user, provider) OAuth session. All methods are
 * async so implementations can hit the DB + envelope encryption.
 */
export interface OAuthStore {
  loadTokens(): Promise<OAuthTokens | undefined>;
  saveTokens(tokens: OAuthTokens): Promise<void>;
  loadClientInformation(): Promise<OAuthClientInformationMixed | undefined>;
  saveClientInformation(info: OAuthClientInformationMixed): Promise<void>;
  loadCodeVerifier(): Promise<string | undefined>;
  saveCodeVerifier(verifier: string): Promise<void>;
  loadState(): Promise<string | undefined>;
  saveState(state: string): Promise<void>;
}

export interface McpOAuthProviderOptions {
  /** Where the provider sends the user after authorization (our callback route). */
  redirectUrl: string;
  clientMetadata: OAuthClientMetadata;
  store: OAuthStore;
  /**
   * Called with the authorization URL the browser must visit. Persist any state
   * and return; do NOT block. The SDK calls this during connect() when interactive
   * authorization is required.
   */
  onRedirect: (url: URL) => void | Promise<void>;
}

export class McpOAuthProvider implements OAuthClientProvider {
  private readonly opts: McpOAuthProviderOptions;

  constructor(opts: McpOAuthProviderOptions) {
    this.opts = opts;
  }

  get redirectUrl(): string {
    return this.opts.redirectUrl;
  }

  get clientMetadata(): OAuthClientMetadata {
    return this.opts.clientMetadata;
  }

  async state(): Promise<string> {
    const existing = await this.opts.store.loadState();
    if (existing) return existing;
    const s = randomBytes(32).toString('base64url');
    await this.opts.store.saveState(s);
    return s;
  }

  clientInformation(): Promise<OAuthClientInformationMixed | undefined> {
    return this.opts.store.loadClientInformation();
  }

  saveClientInformation(info: OAuthClientInformationMixed): Promise<void> {
    return this.opts.store.saveClientInformation(info);
  }

  tokens(): Promise<OAuthTokens | undefined> {
    return this.opts.store.loadTokens();
  }

  saveTokens(tokens: OAuthTokens): Promise<void> {
    return this.opts.store.saveTokens(tokens);
  }

  async redirectToAuthorization(authorizationUrl: URL): Promise<void> {
    await this.opts.onRedirect(authorizationUrl);
  }

  saveCodeVerifier(verifier: string): Promise<void> {
    return this.opts.store.saveCodeVerifier(verifier);
  }

  async codeVerifier(): Promise<string> {
    const v = await this.opts.store.loadCodeVerifier();
    if (!v) throw new Error('No PKCE code verifier saved for this session');
    return v;
  }
}
