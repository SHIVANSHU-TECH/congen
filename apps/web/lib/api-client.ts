import { API_URL } from './utils';
import type {
  AssetsBySceneResponse,
  AuthResponse,
  AvatarResponse,
  Brief,
  MeResponse,
  ProjectResponse,
  ProjectsResponse,
  RenderJobResponse,
  RenderTier,
  SceneResponse,
  ScenePatch,
  ScriptPatch,
  TemplatesResponse,
} from './types';

const TOKEN_KEY = 'congen.token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

/** Typed API error thrown by the client. Mirrors the NestJS error filter. */
export class ApiError extends Error {
  readonly statusCode: number;
  readonly error?: string;
  /** Validation errors may arrive as a string[]. */
  readonly messages?: string[];

  constructor(
    statusCode: number,
    message: string,
    error?: string,
    messages?: string[],
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.error = error;
    this.messages = messages;
  }

  get isAuth() {
    return this.statusCode === 401;
  }
  get isPayment() {
    return this.statusCode === 402;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  /** Skip attaching the bearer token (auth endpoints). */
  noAuth?: boolean;
  signal?: AbortSignal;
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, noAuth, signal } = opts;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  if (!noAuth) {
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
      cache: 'no-store',
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError(
      0,
      `Cannot reach the API at ${API_URL}. Is it running?`,
      'NetworkError',
    );
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  const data = text ? safeJson(text) : undefined;

  if (!res.ok) {
    const rawMessage = (data as { message?: string | string[] })?.message;
    const messages = Array.isArray(rawMessage) ? rawMessage : undefined;
    const message =
      (messages ? messages.join(', ') : (rawMessage as string)) ||
      res.statusText ||
      'Request failed';
    const errName = (data as { error?: string })?.error;
    // A 401 anywhere means the stored token is no longer valid.
    if (res.status === 401 && !noAuth) setToken(null);
    throw new ApiError(res.status, message, errName, messages);
  }

  return data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

/**
 * The single typed API client. Every method matches `docs/api-contract.md`.
 */
export const apiClient = {
  // -- auth --
  register: (input: { email: string; password: string; name?: string }) =>
    request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: input,
      noAuth: true,
    }),
  login: (input: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: input,
      noAuth: true,
    }),
  me: (signal?: AbortSignal) => request<MeResponse>('/auth/me', { signal }),

  // -- projects --
  listProjects: (signal?: AbortSignal) =>
    request<ProjectsResponse>('/projects', { signal }),
  createProject: (brief: Brief) =>
    request<ProjectResponse>('/projects', { method: 'POST', body: brief }),
  getProject: (id: string, signal?: AbortSignal) =>
    request<ProjectResponse>(`/projects/${id}`, { signal }),
  deleteProject: (id: string) =>
    request<void>(`/projects/${id}`, { method: 'DELETE' }),

  // -- script + scene plan --
  generateScript: (id: string) =>
    request<ProjectResponse>(`/projects/${id}/script/generate`, {
      method: 'POST',
    }),
  patchScript: (id: string, patch: ScriptPatch) =>
    request<ProjectResponse>(`/projects/${id}/script`, {
      method: 'PATCH',
      body: patch,
    }),
  patchScene: (id: string, sceneId: number, patch: ScenePatch) =>
    request<SceneResponse>(`/projects/${id}/scenes/${sceneId}`, {
      method: 'PATCH',
      body: patch,
    }),
  approveScript: (id: string) =>
    request<ProjectResponse>(`/projects/${id}/script/approve`, {
      method: 'POST',
    }),

  // -- assets --
  sourceAssets: (id: string) =>
    request<ProjectResponse>(`/projects/${id}/assets/source`, {
      method: 'POST',
    }),
  getAssets: (id: string, signal?: AbortSignal) =>
    request<AssetsBySceneResponse>(`/projects/${id}/assets`, { signal }),
  selectAsset: (id: string, sceneId: number, assetId: string) =>
    request<SceneResponse>(`/projects/${id}/assets/select`, {
      method: 'POST',
      body: { sceneId, assetId },
    }),
  approveAssets: (id: string) =>
    request<ProjectResponse>(`/projects/${id}/assets/approve`, {
      method: 'POST',
    }),

  // -- avatar --
  generateAvatar: (id: string) =>
    request<AvatarResponse>(`/projects/${id}/avatar/generate`, {
      method: 'POST',
    }),
  getAvatar: (id: string, signal?: AbortSignal) =>
    request<AvatarResponse>(`/projects/${id}/avatar`, { signal }),
  approveAvatar: (id: string) =>
    request<ProjectResponse>(`/projects/${id}/avatar/approve`, {
      method: 'POST',
    }),

  // -- render --
  startRender: (id: string, tier?: RenderTier) =>
    request<RenderJobResponse>(`/projects/${id}/render`, {
      method: 'POST',
      body: tier ? { tier } : {},
    }),
  getRender: (id: string, signal?: AbortSignal) =>
    request<RenderJobResponse>(`/projects/${id}/render`, { signal }),
  cancelRender: (id: string) =>
    request<RenderJobResponse>(`/projects/${id}/render/cancel`, {
      method: 'POST',
    }),

  // -- misc --
  listTemplates: (signal?: AbortSignal) =>
    request<TemplatesResponse>('/templates', { signal }),
};

export type ApiClient = typeof apiClient;
