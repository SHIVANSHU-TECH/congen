# ConGen HTTP API contract (v1)

The single coordination artifact between `apps/api` (NestJS) and `apps/web`
(Next.js). Both sides MUST conform to this. All request/response bodies are
JSON. All types reference `@congen/shared` where noted.

- Base URL: `NEXT_PUBLIC_API_URL` (default `http://localhost:4000`)
- Auth: `Authorization: Bearer <jwt>` on every route except `/health`, `/auth/*`.
- Errors: `{ "statusCode": number, "message": string, "error": string }`
  (NestJS default filter). Validation errors → 400 with `message: string[]`.
- Timestamps: ISO-8601 strings.

## Auth

```
POST /auth/register  { email, password, name? }
  → 201 { token, user: { id, email, name } }
POST /auth/login     { email, password }
  → 200 { token, user: { id, email, name } }
GET  /auth/me
  → 200 { user: { id, email, name }, credits: { balance, reserved } }
```

## Projects

```
GET  /projects
  → 200 { projects: ProjectSummary[] }
POST /projects                 body: Brief (see @congen/shared)
  → 201 { project: Project }   # status: draft → kicks off script generation
GET  /projects/:id
  → 200 { project: Project }   # full: brief, script, scenePlan, scenes, assets, avatar, latest renderJob
DELETE /projects/:id
  → 204
```

`ProjectSummary`: `{ id, title, status, renderTier, thumbnailUrl?, createdAt, updatedAt }`
`Project`: summary + `{ brief, script?, scenePlan?, scenes: Scene[], assets: Asset[], avatarRender?, renderJob? }`

## Script + scene plan (checkpoint 1: script_review)

```
POST /projects/:id/script/generate
  → 202 { project }            # (re)generates script + scene plan (async or sync; see status)
PATCH /projects/:id/script      { title?, hook?, body?, cta? }
  → 200 { project }            # manual edit; re-derives scene plan if body changed
PATCH /projects/:id/scenes/:sceneId  { narration?, caption?, caption_emphasis?, visual_type?, asset_query?, layout?, motion?, sfx?, bgm_mood? }
  → 200 { scene }              # edit one scene; validated against @congen/shared Scene
POST /projects/:id/script/approve
  → 200 { project }            # status → assets_review, triggers asset sourcing
```

## Assets (checkpoint 2: assets_review)

```
POST /projects/:id/assets/source
  → 202 { project }            # source candidates for every scene (Pexels→Pixabay)
GET  /projects/:id/assets
  → 200 { assetsByScene: Record<sceneId, Asset[]> }
POST /projects/:id/assets/select   { sceneId: number, assetId: string }
  → 200 { scene }              # choose the asset for a scene
POST /projects/:id/assets/approve
  → 200 { project }            # status → avatar_review, triggers avatar generation
```

## Avatar (checkpoint 3: avatar_review)

```
POST /projects/:id/avatar/generate
  → 202 { avatarRender }       # HeyGen job created; poll status
GET  /projects/:id/avatar
  → 200 { avatarRender }       # { status, storageUrl?, durationSeconds? }
POST /projects/:id/avatar/approve
  → 200 { project }            # status stays avatar_review until render requested
```

## Render (checkpoint 4: rendering → review)

```
POST /projects/:id/render       { tier?: 'standard'|'premium' }
  → 202 { renderJob }          # reserves credits, enqueues BullMQ job
GET  /projects/:id/render       # latest job
  → 200 { renderJob: { id, status, stage, stageProgress, message, outputUrl?, thumbnailUrl?, qualityReport?, error? } }
POST /projects/:id/render/cancel
  → 200 { renderJob }          # releases reserved credits
```

## Realtime progress

Web polls `GET /projects/:id/render` every ~2s while status ∈ {queued,processing}.
(SSE endpoint `GET /projects/:id/render/stream` is OPTIONAL; polling is the v1 baseline.)

## Templates / misc

```
GET /templates          → 200 { templates: Template[] }
GET /health             → 200 { status: 'ok', db: boolean, redis: boolean }
```

## Notes for implementers

- The api owns credit reservation. `POST /render` must fail 402 if
  `balance - reserved < cost(tier)`.
- Signed R2 URLs are returned as `*Url` fields; keys never leak to the client.
- The api enqueues `RenderJobPayload` (see @congen/shared) to the `render` queue;
  the Python worker consumes it and reports progress back by updating the
  `RenderJob` row (shared Postgres) — the api reads that row for `GET /render`.
