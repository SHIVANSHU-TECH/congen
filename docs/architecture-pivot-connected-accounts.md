# ConGen — Architecture Review: User-Connected AI Accounts

> **Status:** Decision gate before implementation. This is the coordination artifact for the
> connected-accounts pivot (like `api-contract.md` for the HTTP surface). Sections A–J.
>
> **TL;DR — the two providers are NOT symmetric:**
> - **HeyGen** → connect the user's own HeyGen account via **Remote MCP + OAuth**. Officially
>   supported, uses the user's existing plan credits. *(One external blocker: domain whitelisting.)*
> - **Claude** → connecting a user's **Claude Pro/Max subscription via OAuth/claude.ai login is
>   explicitly PROHIBITED by Anthropic** for a hosted third-party SaaS. The compliant way to keep
>   provider cost on the user is a **per-user, bring-your-own Anthropic API key** (from their own
>   Console), billed directly to them. We do **not** build a "Connect Claude (OAuth)" flow.

---

## Sources verified (official, current as of 2026-08-31)

- Anthropic — Legal & compliance, "Authentication and credential use":
  https://code.claude.com/docs/en/legal-and-compliance
- HeyGen — Remote MCP overview: https://developers.heygen.com/mcp/overview
- HeyGen — MCP model page (OAuth, all plans): https://www.heygen.com/model-context-protocol

## A. Current architecture (as built)

- npm-workspaces monorepo. **Foundation done & verified:** `packages/shared` (Zod pipeline
  contract), `prisma/` (schema + migration + seed + generated client), `docker/`, `docs/api-contract.md`,
  `README.md`.
- **Not yet built:** `apps/api` (NestJS), `apps/web` (Next.js), `workers/render` (Python). The three
  build sub-agents failed on an **account quota/billing 403** (`预扣费额度失败` — insufficient
  prepaid balance for `claude-opus-4-8-thinking`), not a code error. No code was written by them.
  Implication: build in the main thread until quota is restored; do not rely on parallel sub-agents.
- **Auth model today = API-key-centric and non-compliant with the pivot:** `.env` holds a single
  `ANTHROPIC_API_KEY` + `HEYGEN_API_KEY` for the whole platform. No provider abstraction, no
  `ProviderConnection`, no per-user credentials, no MCP layer.

## B. Proposed architecture (connected accounts)

```
Browser  →  Our API (NestJS)  →  Provider Connection Layer  →  MCP / Official SDK  →  Provider
             (per-user auth)      (packages/providers, server-side only)
```

- New `packages/providers/`:
  - `mcp/` — `client.ts`, `connection-manager.ts`, `auth-manager.ts` (server-side MCP + OAuth).
  - `heygen/heygen-provider.ts` — implements `AvatarProvider` over HeyGen Remote MCP.
  - `claude/claude-provider.ts` — implements `AIProvider` over the Anthropic SDK with a **per-user
    API key** (see C).
- Interfaces (extensible for future OpenAIProvider/GeminiProvider):
  - `AIProvider`: `generateScript`, `generateScenePlan`, `regenerateScene`, `validateStructuredOutput`.
  - `AvatarProvider`: `getAvatars`, `getVoices`, `generateAvatarVideo`, `getGenerationStatus`, `getVideoResult`.
- `ProviderConnection` persistence + encrypted per-user credential storage (see E, G).
- The render worker, R2 storage, BullMQ queue, Pexels/Pixabay sourcing, QC — **unchanged** by this
  pivot. This pivot only changes *how AI/avatar provider calls are authenticated and billed*.

## C. Provider authentication architecture  ← the decisive section

### C1. Claude — subscription OAuth is PROHIBITED; use per-user API key

Anthropic's Legal & compliance page states verbatim:

> "**Developers** building products or services that interact with Claude's capabilities, including
> those using the Agent SDK, should use **API key authentication** through Claude Console or a
> supported cloud provider. **Anthropic does not permit third-party developers to offer Claude.ai
> login into their own applications, or to route requests through Free, Pro, or Max plan credentials
> on behalf of their users.** Moreover, developers may not collect, store, or intermediate Claude.ai
> credentials or session tokens — sign-in to a Claude account must complete through Anthropic's own flow."

**Determination:** The pivot's desired "Connect Claude account (OAuth) → uses the user's Claude
subscription credits" flow is **not permitted** for our hosted SaaS. Per the standing instruction
*"If Anthropic does NOT officially permit this architecture, DO NOT invent a workaround"* — we do not
build it, and we do not silently fall back to a shared platform key as the default UX.

**Compliant path that still keeps provider cost on the user (V1 default):**
- **Per-user, bring-your-own Anthropic API key.** The user creates a key in *their own* Anthropic
  Console; usage is billed to them under their own agreement. This is explicitly allowed: *"This does
  not restrict how customers provision and manage their own API keys … provided the resulting usage
  is billed to the key owner … and is not resold or intermediated."*
- Keep the `ClaudeProvider` interface exactly as designed; its `authMode` is **`api`**, not `oauth`.
- `ClaudeProvider` calls the **Anthropic Messages API** (`@anthropic-ai/sdk`) with structured outputs
  for script/scene JSON — the Agent SDK is not required for this workload.

**Product consequence to communicate (not a workaround, a disclosure):** users need their own
*Anthropic API account* (pay-as-you-go), which is separate from a Claude Pro/Max *subscription*. A
user who only has Pro/Max cannot connect. See J for the mitigation options.

**Optional future fallback (NOT V1 default):** a platform-owned API key paired with *our* product
credits — i.e. we bear Anthropic cost and price it into ConGen credits. This is a Commercial-Terms
resale posture and a deliberate business decision, kept behind the same `AIProvider` interface.

### C2. HeyGen — Remote MCP + OAuth is supported and is the primary path

HeyGen Remote MCP is exactly the connected-account model the pivot wants:
- **Endpoint:** `https://mcp.heygen.com/mcp/v1/` (keep configurable in `HeyGenProviderConfig`).
- **Auth:** one-time **browser OAuth**, "no API key required," "tied to your HeyGen account."
- **Plans:** "available on all HeyGen plans."
- **Billing:** "Video generation uses the credits included in your existing HeyGen plan." ✓ matches
  "uses the user's connected HeyGen plan."
- **Tools we need** (discovered live, not hardcoded): `create_video` (Avatar III/IV/V) & get
  details/status, `list voices` / `create_speech`, avatar groups/looks, `get_current_user` (profile +
  remaining credits), `search_audio_sounds`. These map cleanly onto `AvatarProvider`.

**Caveat / external dependency (see J):** "HeyGen Remote MCP uses **domain whitelisting**." Our
production domain must be whitelisted via HeyGen's intake form before our web app can connect as an
OAuth MCP client. Request this early.

## D. MCP architecture (server-side only)

- **Never exposed to the browser.** The browser only ever talks to our API; the MCP client, tokens,
  and tool calls live in `packages/providers` on the server.
- **OAuth client:** Authorization-Code + PKCE. `auth-manager.ts` runs the flow (build authorize URL,
  handle callback, exchange code, persist encrypted token set, refresh on expiry, revoke on disconnect).
- **`connection-manager.ts`:** per-user MCP client sessions, tool discovery (list tools on connect,
  cache the schema), lifecycle → connection-state machine (below), reauth prompts.
- **`client.ts`:** thin MCP transport wrapper (Streamable HTTP) pointed at the configurable endpoint.
- HeyGen MCP tool schemas are **not a versioned contract** — validate tool inputs/outputs with Zod at
  our boundary and fail gracefully on drift.

## E. Database changes

Add model `ProviderConnection` (Prisma):

| field | type | notes |
|---|---|---|
| `id` | String @id | cuid |
| `userId` | String | FK → User; **unique with `provider`** (one connection per provider per user) |
| `provider` | enum `ProviderKind` | `claude` \| `heygen` |
| `authMode` | enum `AuthMode` | `api` (Claude) \| `mcp` (HeyGen); `oauth`/`agent_sdk` defined but disabled |
| `status` | enum `ConnectionStatus` | see F |
| `encryptedCredentialRef` | String? | ciphertext / KMS ref — **never plaintext** (see G) |
| `providerAccountId` | String? | e.g. HeyGen account id from `get_current_user` |
| `metadata` | Json? | non-secret display data (plan name, avatar/voice defaults, scopes) |
| `createdAt`/`updatedAt` | DateTime | |

- Add enums `ProviderKind`, `AuthMode`, `ConnectionStatus`. Relation `User 1—N ProviderConnection`
  with per-user isolation enforced in every query.
- Claude connection stores an encrypted **API key**; HeyGen stores an encrypted **OAuth token set**
  (access + refresh + expiry). Env-level provider keys are no longer the source of truth.

## F. UI changes

- **"Connected Accounts" page** — two premium cards on the dark "AI Creative Production OS" theme:
  - **Claude** — "Script + scene intelligence." Action: **"Connect with API key"** (paste a key from
    *your* Anthropic Console; link out). A short line explains *why it's a key, not a login*
    ("Anthropic requires API-key auth for third-party apps"). **No** Claude OAuth button.
  - **HeyGen** — "Avatar + voice generation." Action: **"Connect HeyGen"** → OAuth → "● Connected".
    Copy: "Generation uses your connected HeyGen plan."
- **Connection states** (drive card UI + actionable copy, never "Something went wrong"):
  `NOT_CONNECTED → CONNECTING → CONNECTED`, plus `EXPIRED`, `REAUTH_REQUIRED` ("Claude connection
  needs attention"), `ERROR`, `DISCONNECTED`.
- The 6-step create flow **gates** on the required connection(s) being `CONNECTED` before the
  corresponding stage runs. "AI agent team" checklist is derived from real backend job/stage state.
- Keep **our** product credits visually distinct from provider usage; never show provider credits as
  ours; no "unlimited/free" language.

## G. Security model

- **Encryption at rest:** envelope encryption — app-level AES-256-GCM with a key from a secret store
  (`CRED_ENC_KEY` / KMS). Encrypt on write, decrypt only server-side at call time.
- **Never:** in `NEXT_PUBLIC_*`, sent to the browser, stored plaintext in the DB, or written to logs
  (no keys, tokens, or signed URLs in logs).
- **MCP + provider calls are server-side only.** Per-user isolation on every project and connection
  query (no cross-user access).
- We are **compliant** with Anthropic's rules: we do not offer claude.ai login, do not collect/store
  claude.ai session tokens, and do not intermediate subscription credentials — the only Claude secret
  we hold is the user's *own API key*, which they provisioned and which is billed to them.
- OAuth token refresh + revoke-on-disconnect for HeyGen; validate/redact all AI output before it
  reaches Prisma or FFmpeg (unchanged rule).

## H. Deployment model

- Web → Vercel; API + render worker → Railway/Render; managed Postgres + Redis; media → Cloudflare R2.
  (Unchanged.)
- **Env changes:** `ANTHROPIC_API_KEY` / `HEYGEN_API_KEY` become **non-required** (dev/single-tenant
  fallback only). Add: `CRED_ENC_KEY` (credential encryption), `HEYGEN_MCP_ENDPOINT` (default
  `https://mcp.heygen.com/mcp/v1/`), HeyGen OAuth client id/secret + `OAUTH_REDIRECT_BASE`.
- **Ops prerequisite:** submit our production domain to HeyGen's Remote MCP whitelisting intake.

## I. Migration plan from the current API-key implementation

1. Demote `.env` `ANTHROPIC_API_KEY`/`HEYGEN_API_KEY` from required platform secrets to optional
   dev-only fallback; the **user-supplied keys already in `.env` are not the product mechanism** —
   they stay only as an optional local single-tenant fallback, removed from the default onboarding UX.
2. Add `ProviderConnection` + enums; migration; credential-encryption helper.
3. Build `packages/providers` (interfaces, `ClaudeProvider` [api], `HeyGenProvider` [mcp], MCP
   client/connection-manager/auth-manager).
4. Refactor API AI/avatar call sites to resolve **per-user** credentials via `ProviderConnection`
   instead of reading env keys; block generation when the needed connection isn't `CONNECTED`.
5. Add connection + OAuth endpoints to `docs/api-contract.md` (list connections, start/callback
   HeyGen OAuth, save/rotate/delete Claude key, connection status).
6. Revise `README.md` + `.env.example` to the connected-accounts model.
7. Request HeyGen domain whitelisting (external, do early).

## J. Risks / blockers

1. **BLOCKER — HeyGen domain whitelisting** (external). Our web app can't complete the MCP OAuth flow
   until HeyGen whitelists our domain. Request immediately; until then, HeyGen connect works only from
   already-supported hosts.
2. **DECIDED — Claude subscription OAuth not permitted.** Resolved by using per-user API keys. Product
   implication: users need an *Anthropic API account*, not just Claude Pro/Max. **Mitigation options
   to choose from:** (a) require BYO API key and explain clearly; (b) offer a "ConGen-managed"
   alternative using a platform key + our credits (Commercial-Terms resale, we bear cost) as a paid
   tier. V1 default = (a); (b) stays behind the `AIProvider` interface for later.
3. **MCP integration risk:** OAuth client complexity, token refresh/expiry, and unversioned HeyGen
   tool schemas → Zod-validate at the boundary, degrade gracefully.
4. **Environment quota:** sub-agent spawning is currently blocked by an account billing 403 → execute
   the build in the main thread.
5. **Compliance posture:** we never run/modify the Claude Code binary and never intermediate
   subscription credentials, so the Messages-API + per-user-key design stays within Anthropic's terms.

---

## Recommendation

Proceed with the pivot **as specified for HeyGen** (MCP + OAuth) and **with the one compliant change
for Claude** (per-user API key instead of subscription OAuth). This honors every security constraint
and the "user's provider account bears provider usage" goal, without inventing a prohibited workaround.
Await confirmation on J.1 (kick off whitelisting) and J.2 (V1 = BYO key vs. also offer managed tier)
before building `packages/providers`.

