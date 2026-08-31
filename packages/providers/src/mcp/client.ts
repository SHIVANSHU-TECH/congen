/**
 * MCP client wrapper (Streamable HTTP).
 *
 * Thin layer over @modelcontextprotocol/sdk's Client + StreamableHTTPClientTransport.
 * SERVER-SIDE ONLY. Never import into the browser bundle: this speaks to remote
 * MCP servers on behalf of a user using their OAuth tokens.
 *
 * The transport is driven by an OAuthClientProvider (see auth-manager.ts) so
 * token refresh + the initial authorization redirect are handled by the SDK.
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js';
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';
import { ProviderError, type ProviderKind } from '../types.js';

const CLIENT_INFO = { name: 'congen', version: '1.0.0' } as const;

export interface McpClientOptions {
  provider: ProviderKind;
  endpoint: string;
  authProvider: OAuthClientProvider;
  /** Optional pre-existing MCP session id to resume. */
  sessionId?: string;
}

/** A connected MCP client plus the (possibly newly-issued) session id. */
export interface McpSession {
  client: Client;
  sessionId: string | undefined;
  /** Tool names advertised by the server, discovered at connect time. */
  toolNames: string[];
}

/**
 * Connect to a remote MCP server and discover its tools.
 *
 * Throws ProviderError('reauth_required') when the server demands an OAuth
 * authorization the current tokens can't satisfy — the caller surfaces this to
 * the UI as a "reconnect" action; the redirect URL is captured by the
 * authProvider's redirectToAuthorization().
 */
export async function connectMcp(opts: McpClientOptions): Promise<McpSession> {
  const { provider, endpoint, authProvider, sessionId } = opts;
  const client = new Client(CLIENT_INFO);
  const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
    authProvider,
    sessionId,
  });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    return {
      client,
      sessionId: transport.sessionId,
      toolNames: tools.map((t) => t.name),
    };
  } catch (err) {
    await safeClose(client);
    if (err instanceof UnauthorizedError) {
      throw new ProviderError(provider, 'reauth_required', 'MCP authorization required', false);
    }
    throw new ProviderError(provider, 'provider_error', `MCP connect failed: ${(err as Error).message}`, true);
  }
}

async function safeClose(client: Client): Promise<void> {
  try {
    await client.close();
  } catch {
    /* best-effort */
  }
}

/**
 * Call an MCP tool and return its structured result.
 *
 * Prefers the server's structuredContent; otherwise concatenates text blocks
 * and JSON-parses them. Throws ProviderError on tool error (isError) or when
 * the payload can't be interpreted.
 */
export async function callTool<T = unknown>(
  provider: ProviderKind,
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<T> {
  let res: Awaited<ReturnType<Client['callTool']>>;
  try {
    res = await client.callTool({ name, arguments: args });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      throw new ProviderError(provider, 'reauth_required', 'MCP authorization expired', false);
    }
    throw new ProviderError(provider, 'provider_error', `MCP tool ${name} failed: ${(err as Error).message}`, true);
  }

  if (res.structuredContent !== undefined) return res.structuredContent as T;

  const text = Array.isArray(res.content)
    ? res.content
        .filter((b): b is { type: 'text'; text: string } => (b as { type?: string }).type === 'text')
        .map((b) => b.text)
        .join('')
    : '';

  if (res.isError) {
    throw new ProviderError(provider, 'provider_error', `MCP tool ${name} error: ${text || 'unknown'}`, true);
  }
  if (!text.trim()) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    // Some tools return plain strings (e.g. an ID); hand it back verbatim.
    return text as unknown as T;
  }
}
