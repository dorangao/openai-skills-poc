# OpenAI Skills Console Design

## Goal

Build a local proof of concept for creating, editing, uploading, versioning, and triggering OpenAI Agent Skills. The proof of concept should work from this repo, but its UI and API contract should be shaped so the flow can later move into `/Users/dg650h/app/que-agentic`.

## Sources

The design follows the current OpenAI Skills guide and API reference:

- Skills are versioned bundles of files with one `SKILL.md` manifest and instructions file.
- Hosted shell execution uses uploaded `skill_reference` attachments.
- Local shell execution uses local skill paths instead of hosted `skill_reference` attachments.
- Skills can be uploaded as multipart directories or as a zip containing one top-level folder.
- Skill bundles allow one `SKILL.md` or `skill.md`, at most 500 files, a 50 MB zip limit, and a 25 MB maximum uncompressed file size.

## Migration Target

The target integration is `que-agentic`, which currently has:

- A Next.js 15 and React web app under `apps/web`.
- A separate API service under `services/api`.
- Existing React Query conventions in the web app.
- A deployment model where the web and API boundary matters.

This POC should therefore avoid a single-process demo-only shape. The frontend should be a Next.js-style React app and the backend should expose a narrow HTTP contract that can later be reimplemented in `que-agentic`'s API service.

## Reuse Decision

Reuse selected implementation patterns from `/Users/dg650h/study/llm-skills-poc`, but do not copy the project wholesale.

Reusable pieces:

- File-backed editor/store patterns: safe path resolution, exact manifest-relative file targeting, symlink rejection, atomic writes, rollback on validation failure, skill-level mutation locks, and timestamped backups.
- Express API structure and JSON error normalization.
- Docker convention for writable `skills/` and `.data/` mounts.
- Test patterns for path traversal, backup, restore, rollback, and route-level behavior.

Rewrite these pieces:

- Skill schema and registry. `llm-skills-poc` uses a custom `skill.yaml` plus separate `instructions.md`; OpenAI Skills use `SKILL.md`.
- Runner logic. The old deterministic `pr-review` runner does not match OpenAI Responses local and hosted shell execution.
- UI. The old `/admin` page is vanilla HTML served by Express; this POC needs a React surface that can move toward `que-agentic`.

## Repository Shape

Use a TypeScript workspace:

```text
skills-poc/
  apps/
    api/
    web/
  packages/
    skill-core/
  skills/
    basic-math/
    csv-insights/
  docs/
    superpowers/
      specs/
```

`apps/api` hosts the local API for skill filesystem operations, OpenAI upload/version calls, and trigger requests.

`apps/web` hosts the Next.js-style React UI. It should use a route structure and component organization that can be moved into `que-agentic/apps/web` with limited reshaping.

`packages/skill-core` owns the reusable domain code: `SKILL.md` parsing, validation, safe filesystem operations, zip packaging, OpenAI request/response contracts, and local metadata persistence.

`skills/` contains Agent Skills-compatible sample bundles with `SKILL.md`, scripts, examples, and templates.

`.data/` stores generated zip files, upload metadata, backups, and run traces. It is not committed.

## Skill Bundle Format

Each skill is one top-level folder:

```text
skills/basic-math/
  SKILL.md
  scripts/
    calculate.mjs
  examples/
    add-and-area.md
  templates/
    result.md
```

`SKILL.md` front matter contains at minimum:

```yaml
---
name: basic-math
description: Perform deterministic arithmetic checks using the bundled helper script.
---
```

The body explains when to use the skill, when not to use it, how to run included scripts, expected outputs, verification steps, and safety notes.

The registry must reject:

- Missing `SKILL.md` or `skill.md`.
- More than one case-insensitive manifest file.
- Missing or invalid `name` or `description` front matter.
- Skill names that are unsafe for local directory and API usage.
- File paths that escape the skill directory or cross symlinks during editable operations.

## API Contract

Use stable JSON endpoints under `/api`:

```text
GET  /api/healthz
GET  /api/skills
POST /api/skills
GET  /api/skills/:name
GET  /api/skills/:name/editor
PUT  /api/skills/:name/files
POST /api/skills/:name/restore
POST /api/skills/:name/package
POST /api/openai/skills/upload
POST /api/openai/skills/:skillId/versions
GET  /api/openai/skills
POST /api/runs/local
POST /api/runs/hosted
GET  /api/runs
```

`GET /api/skills` lists local skill bundles and their current local validation state.

`POST /api/skills` creates a new skill folder from a small starter template.

`GET /api/skills/:name/editor` returns editable files for the selected bundle. The initial editable set is `SKILL.md`, scripts, examples, and templates.

`PUT /api/skills/:name/files` saves one existing editable file by manifest-relative path. It validates the resulting bundle before committing the write.

`POST /api/skills/:name/restore` restores the latest backup for one file and revalidates the bundle.

`POST /api/skills/:name/package` creates a zip containing one top-level folder and stores it under `.data/packages/`.

`POST /api/openai/skills/upload` uploads a local package to `/v1/skills` when `OPENAI_API_KEY` is configured. Without credentials, mock mode returns a deterministic placeholder response and marks it as mock.

`POST /api/openai/skills/:skillId/versions` uploads a new immutable hosted skill version from a selected local package.

`GET /api/openai/skills` lists hosted skills when credentials are configured. In mock mode it returns locally persisted upload metadata.

`POST /api/runs/local` calls the Responses API with shell tool environment type `local` and local skill path metadata.

`POST /api/runs/hosted` calls the Responses API with shell tool environment type `container_auto` and `skill_reference` attachments.

`GET /api/runs` returns recent local and hosted run traces from `.data/runs`.

## OpenAI Integration

The OpenAI client lives behind a small adapter interface:

```ts
interface SkillsProvider {
  listSkills(): Promise<HostedSkill[]>;
  uploadSkillZip(zipPath: string): Promise<HostedSkill>;
  createSkillVersion(skillId: string, zipPath: string, makeDefault?: boolean): Promise<HostedSkillVersion>;
  runWithLocalSkill(request: LocalRunRequest): Promise<RunResult>;
  runWithHostedSkill(request: HostedRunRequest): Promise<RunResult>;
}
```

Provide two implementations:

- `OpenAISkillsProvider`, which uses the real OpenAI API.
- `MockSkillsProvider`, which returns deterministic responses for development and tests.

The API chooses real mode only when `OPENAI_API_KEY` is present and mock mode is not forced.

Hosted runs should support version pinning. The UI should show whether a run used default, latest, or an explicit version.

## UI Design

The first screen is the usable operator console, not a landing page.

Primary areas:

- Left skill library: local skills, validation state, hosted upload status, selected skill.
- Main editor: tabs for `SKILL.md`, scripts, examples, templates, and generated package metadata.
- Right operations panel: package, upload, create hosted version, local trigger, hosted trigger.
- Bottom console: recent run traces, request mode, response text, model, skill reference, errors.

Expected controls:

- Icon buttons for refresh, package, upload, run, restore, copy, and delete-like destructive actions only when implemented.
- Segmented controls for local versus hosted execution.
- Inputs for model, prompt, hosted skill id, version, and package selection.
- Checkbox or toggle for mock mode where applicable.
- Inline status chips for valid, invalid, packaged, uploaded, mock, and errored states.

The UI should be dense and work-focused. It should match the kind of operational surface already present in `que-agentic`, using React Query for server state and small reusable components rather than a decorative dashboard.

## Safety And Controls

Skill content is privileged instruction input. The console should:

- Show a review warning before uploading or running a hosted skill.
- Keep network access disabled by default unless the user explicitly adds it later.
- Avoid allowing arbitrary end-user skill catalog selection.
- Treat tool output and skill content as untrusted text in the UI.
- Require confirmation for destructive or high-impact actions once those actions exist.
- Redact API keys, tokens, credentials, passwords, and authorization headers from run traces.

## Error Handling

The API returns JSON errors:

```json
{ "error": "message", "code": "optional_code" }
```

Use:

- `400` for invalid payloads, invalid skill bundles, or OpenAI validation errors caused by user input.
- `404` for missing skills, files, packages, hosted metadata, or run traces.
- `409` for conflicts such as trying to create an existing skill.
- `500` only for unexpected filesystem or runtime failures.

The UI keeps unsaved editor content after save errors and shows the exact validation message inline.

## Testing

Add focused tests around:

- `SKILL.md` parsing and front matter validation.
- Case-insensitive single-manifest validation.
- Safe path resolution and symlink rejection.
- Atomic writes, rollback on failed validation, and backup restore.
- Zip packaging with one top-level folder.
- Mock provider upload/version/list behavior.
- API contract routes for list, create, edit, package, upload, local run, hosted run, and traces.
- UI smoke tests for the main console with mocked API calls.

Verification commands:

```sh
npm test
npm run build
```

If the dev server is run, verify:

```sh
curl http://localhost:<api-port>/api/healthz
```

For frontend verification, open the local Next.js app and confirm the console renders, a sample skill can be selected, packaged, uploaded in mock mode, and triggered in mock local and hosted modes.

## Docker

Include Docker support in the initial scope:

- API container with `skills/` and `.data/` writable mounts.
- Web container or documented local web command.
- Compose file that starts API and web together.

The compose setup should avoid hardcoding host-only paths so the same layout can later be adapted to `que-agentic` containers.

## Success Criteria

The POC is complete when:

- A user can create a starter skill from the UI.
- A user can edit `SKILL.md` and supporting files through the UI with safe validation.
- A user can package a skill as a zip with one top-level folder.
- A user can upload a skill or create a version in mock mode without credentials.
- A user with `OPENAI_API_KEY` can run the real upload/version/trigger paths.
- A user can trigger local and hosted runs from the UI.
- Recent run traces show enough detail to debug the mode, skill reference, prompt, response, and errors.
- The core API contract is narrow enough to port into `que-agentic` without binding the UI to Node-specific internals.
