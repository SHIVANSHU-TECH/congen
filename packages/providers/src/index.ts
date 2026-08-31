/**
 * @congen/providers — public surface.
 *
 * SERVER-SIDE ONLY. Never import this package (or anything it re-exports) into
 * the browser bundle: it handles per-user provider credentials and remote MCP
 * connections. See ./types.ts for the security contract.
 */

// Types, contracts, errors
export * from './types.js';

// Per-user credential envelope encryption
export {
  CredentialStore,
  resolveMasterKey,
  safeEqual,
} from './credential-store.js';

// Claude (AIProvider) — per-user BYO API key ('api') or platform key ('managed')
export {
  ClaudeProvider,
  type ClaudeProviderOptions,
} from './claude/claude-provider.js';

// MCP layer (HeyGen and future MCP providers)
export {
  connectMcp,
  callTool,
  type McpClientOptions,
  type McpSession,
} from './mcp/client.js';
export {
  McpOAuthProvider,
  type OAuthStore,
  type McpOAuthProviderOptions,
} from './mcp/auth-manager.js';
export {
  McpConnectionManager,
  type McpConnectionConfig,
} from './mcp/connection-manager.js';

// HeyGen (AvatarProvider) — Remote MCP + OAuth, plus a gated dev stub
export {
  HeyGenProvider,
  DEFAULT_HEYGEN_TOOLS,
  type HeyGenToolMap,
  type HeyGenProviderOptions,
} from './heygen/heygen-provider.js';
export {
  HeyGenStubProvider,
  type HeyGenStubOptions,
} from './heygen/heygen-stub-provider.js';
