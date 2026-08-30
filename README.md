# ConGen

**AI short-form reel generation SaaS** — turn a topic into an Instagram-ready 9:16 reel with zero manual video editing, through a human-in-the-loop pipeline:

> **Topic → Script → Scene Plan → Assets → Avatar → Composition → Quality Check → Final Reel**

After each major AI stage there is an **approval checkpoint** (brief · script + scene plan · assets · avatar · final render) where you Approve / Edit / Regenerate. Think "Claude Code / Cursor, but for short-form video production."

---

## Monorepo layout

```
congen/
├─ apps/
│  ├─ web/            Next.js + TypeScript + Tailwind (premium dark UI)
│  └─ api/            NestJS + TypeScript (REST, auth, credits, queue producer)
├─ workers/
│  └─ render/         Python FFmpeg + PIL render worker (BullMQ consumer)
├─ packages/
│  └─ shared/         Zod schemas + types + constants (the pipeline contract)
├─ prisma/            schema.prisma + seed.ts (PostgreSQL)
├─ docker/            docker-compose (Postgres + Redis) + Dockerfiles
└─ docs/              api-contract.md and design notes
```

The `@congen/shared` package is the **single source of truth** for the scene-plan
JSON contract shared by the API, web app and Python worker. `docs/api-contract.md`
is the source of truth for the HTTP surface.

## Architecture

- **Frontend**: Next.js (Vercel). Talks to the API over REST; never holds secret keys.
- **API**: NestJS (Railway/Render). Auth (JWT), projects, AI orchestration (Anthropic), asset sourcing (Pexels→Pixabay), HeyGen avatars, credits, R2 storage, and the BullMQ render-job producer.
- **Render worker**: Python + FFmpeg (Railway/Render). BullMQ consumer; composes the reel per the proven v7 spec and reports real stage progress by updating the render-job row.
- **Data**: PostgreSQL (Prisma) + Redis (BullMQ) + Cloudflare R2 (media, zero egress).
- **AI**: Anthropic Claude for script / scene plan / asset queries / caption emphasis (all schema-validated with a repair retry). HeyGen for avatar + voice.

No AWS in V1. FFmpeg rendering never runs on Vercel.

## Prerequisites

- Node.js ≥ 20, npm ≥ 10
- Docker (for local Postgres + Redis)
- Python 3.11 + FFmpeg (only to run the render worker locally; the Docker image bakes FFmpeg in)
- API keys: `ANTHROPIC_API_KEY`, `HEYGEN_API_KEY`, `PEXELS_API_KEY`, `PIXABAY_API_KEY`, and Cloudflare R2 credentials

## Local setup

```bash
# 1. Install workspace deps
npm install

# 2. Configure env
cp .env.example .env        # fill in your keys (never commit .env)

# 3. Start infra (Postgres + Redis)
npm run infra:up

# 4. Database
npm run prisma:generate
npm run prisma:migrate      # creates tables
npm run prisma:seed         # demo user (demo@congen.dev / demo1234) + templates

# 5. Run API + web
npm run dev                 # api on :4000, web on :3000

# 6. Run the render worker (separate terminal; needs FFmpeg)
cd workers/render
pip install -r requirements.txt
python -m app.worker
```

## Useful scripts (root)

| Command | Description |
| --- | --- |
| `npm run build` | Build shared → api → web |
| `npm run dev` | Run api + web together |
| `npm test` | Run shared + api test suites |
| `npm run typecheck` | Typecheck all workspaces |
| `npm run infra:up` / `infra:down` | Start/stop Postgres + Redis |
| `npm run prisma:migrate` / `prisma:studio` / `prisma:seed` | DB workflows |

## Deployment (V1)

- **web** → Vercel (`apps/web`), env `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_NAME`.
- **api** → Railway/Render from `docker/api.Dockerfile`.
- **render worker** → Railway/Render from `docker/render.Dockerfile` (FFmpeg baked in).
- **Postgres + Redis** → managed instances (Railway/Render/Upstash).
- **Media** → Cloudflare R2 bucket `congen-media`.

## Security

- Secrets live only in server-side env. **Never** exposed via `NEXT_PUBLIC_*`, never committed.
- FFmpeg commands are built from argument lists (no shell interpolation of user input); filenames sanitized; asset URLs validated.
- AI output is always Zod-validated before it reaches the database or the renderer.
- Logs never contain keys, tokens, or signed URLs.

## Credits

Configurable via env (`CREDITS_*`). Defaults: signup grant 10, standard render 1 credit, premium render 4. No payment processing in V1.
"# congen" 
