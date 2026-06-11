# OpenAI Skills Console POC

This repo is a local proof of concept for creating, editing, packaging, uploading, versioning, and triggering OpenAI Agent Skills.

It is shaped for later migration into `/Users/dg650h/app/que-agentic`: the UI is a Next.js-style React app, while skill operations sit behind a narrow HTTP API.

## What It Includes

- OpenAI-compatible skill bundles under `skills/`.
- `packages/skill-core` for `SKILL.md` parsing, local registry operations, safe editing, backups, zip packaging, mock/real OpenAI provider adapters, and redacted run traces.
- `apps/api` Express service exposing `/api/*`.
- `apps/web` operator console for library, editor, package/upload/version, local/hosted trigger, and run traces.
- Docker Compose with writable `skills/` and `.data/` mounts.

## Local Setup

```sh
npm install
npm test
npm run build
```

Start the API:

```sh
npm run dev:api
```

Start the web app in another terminal:

```sh
npm run dev:web
```

Open:

```text
http://localhost:3000
```

The web app rewrites `/api/*` to `http://localhost:3001` by default. Override with `API_BASE_URL`.

## Mock Mode

Mock mode is enabled by default in `.env.example`:

```sh
SKILLS_MOCK_MODE=1
```

Mock mode lets you package, upload, create versions, and run local/hosted trigger flows without an OpenAI API key. Mock hosted-skill metadata and run traces are stored under `.data/`.

## Real OpenAI Mode

Set:

```sh
OPENAI_API_KEY=...
SKILLS_MOCK_MODE=0
```

Then use the same UI or API routes. Hosted runs use `skill_reference` attachments with the shell tool; local runs use local skill paths.

## API Routes

```text
GET  /api/healthz
GET  /api/skills
POST /api/skills
GET  /api/skills/:name
GET  /api/skills/:name/editor
PUT  /api/skills/:name/files
POST /api/skills/:name/restore
POST /api/skills/:name/package
GET  /api/openai/skills
POST /api/openai/skills/upload
POST /api/openai/skills/:skillId/versions
POST /api/runs/local
POST /api/runs/hosted
GET  /api/runs
```

## Docker

```sh
docker compose up --build
```

API:

```text
http://localhost:3001/api/healthz
```

Web:

```text
http://localhost:3000
```

The Compose setup mounts:

- `./skills:/app/skills`
- `./.data:/app/.data`

That keeps skill edits, generated packages, mock hosted metadata, backups, and traces outside the container.

## Que Agentic Migration Boundary

The intended migration unit is the API contract plus React screens:

- Port `packages/skill-core` behavior into the `que-agentic` API service or wrap it behind equivalent Python endpoints.
- Move the React console components into `que-agentic/apps/web`.
- Keep `/api/*` route names stable so the UI is not tied to Node internals.

