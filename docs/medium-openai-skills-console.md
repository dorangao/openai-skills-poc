# Turning OpenAI Skills Into an Operator Console

How a local TypeScript POC made skill creation, safe editing, packaging, mock upload, versioning, and local or hosted runs feel like one workflow.

A skill bundle can look almost too simple: one `SKILL.md` file, a few supporting scripts, maybe an example or template.

That simplicity is the point. It is also the trap.

The moment a team wants to create skills, edit them safely, package them, upload them, version them, trigger them locally or in a hosted runtime, and inspect what happened afterward, the problem stops being "where do we put this markdown file?" It becomes an operations problem.

This proof of concept started from that exact tension. The goal was to build a local console for OpenAI Agent Skills that could work as a small standalone project today, but still have the right shape to migrate into a larger application later.

> The core lesson: treat skills as deployable instruction artifacts, not loose markdown snippets.

That single shift changed the architecture.

## The POC In One Sentence

This repo is a local proof of concept for creating, editing, packaging, uploading, versioning, and triggering OpenAI-compatible skill bundles through a Next.js-style operator console and a narrow HTTP API.

The important design choice is that the UI does not reach directly into the filesystem or provider logic. Instead, the project is split into three layers:

| Layer | What it owns |
| --- | --- |
| `packages/skill-core` | `SKILL.md` parsing, registry operations, safe file editing, backups, zip packaging, provider adapters, and redacted run traces |
| `apps/api` | Stable Express routes under `/api/*` for the UI and future migration target |
| `apps/web` | A React operator console for selecting, editing, packaging, uploading, versioning, triggering, and auditing skills |

The sample bundles live under `skills/`, and generated artifacts live under `.data/`: packages, mock hosted metadata, backups, and run traces.

That split is small enough for a POC, but it avoids the common demo mistake of building a single-process app that cannot survive contact with a real product boundary.

## The Mental Model: A Skill Lifecycle

The console is built around a lifecycle, not a document editor.

| Step | What happens | Why it matters |
| --- | --- | --- |
| Create or load | Discover local skill folders and parse `SKILL.md` | The manifest becomes the source of truth |
| Edit | Modify bundle files through a safe editor store | Skill content is privileged instruction input |
| Validate | Re-read the bundle after saves | Broken manifests are caught before they stick |
| Package | Zip the skill as one top-level folder | Uploads need a predictable artifact shape |
| Upload | Send a package to a mock or real provider | Local iteration does not require real credentials |
| Version | Create a hosted immutable version | Hosted runs can be pinned or advanced |
| Trigger | Run locally or against a hosted skill reference | The same UI can compare execution modes |
| Audit | Persist redacted traces | Operators need to know what ran and what came back |

This is the shape I wanted: a workflow that makes skills feel operational without hiding the underlying mechanics.

## The Failure Mode: Markdown Is Not Enough

The easy version of this project would have been a file browser with a textarea.

That would work for a demo. It would not be trustworthy.

A skill editor has to deal with a few uncomfortable details:

- A bundle can be missing `SKILL.md`.
- A bundle can contain both `SKILL.md` and `skill.md`.
- The manifest can declare a name that does not match the directory.
- An editor path can try to escape the skill folder.
- A symlink can make a path look local while pointing somewhere else.
- A failed save can leave the bundle in an invalid state.
- A trace can accidentally persist an API key or token.

So most of the interesting work is not in the button that says "Save." It is in everything that button must guarantee.

The manifest parser validates front matter with `yaml` and `zod`. The registry rejects unsafe skill names and mismatched manifests. The editor store checks paths, rejects symlink traversal, writes backups, saves atomically, validates the resulting bundle, and rolls back if validation fails.

That is a lot of ceremony for a markdown file. It is also exactly the point.

> Skill instructions are executable context. The editor has to behave more like a deployment surface than a note-taking app.

## The Interface That Keeps The System Portable

The project hides OpenAI-specific behavior behind a small provider interface.

```ts
interface SkillsProvider {
  listSkills(): Promise<HostedSkill[]>;
  uploadSkillZip(input: UploadSkillZipInput): Promise<HostedSkill>;
  createSkillVersion(input: CreateSkillVersionInput): Promise<HostedSkillVersion>;
  runWithLocalSkill(request: LocalRunRequest): Promise<RunResult>;
  runWithHostedSkill(request: HostedRunRequest): Promise<RunResult>;
}
```

There are two implementations:

- `MockSkillsProvider`, which returns deterministic upload, version, local run, and hosted run responses.
- `OpenAISkillsProvider`, which calls the real OpenAI endpoints and Responses API flow when credentials are configured.

This made the UI useful before real credentials entered the loop. It also gave the tests a stable target: package a skill, mock-upload it, create a version, run locally, run hosted, and inspect traces.

In practice, this is one of the strongest patterns in the POC. The mock provider is not a throwaway fake. It is the development mode.

## The API Boundary Is The Migration Strategy

The Express API exposes a narrow contract:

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

That route list is intentionally boring.

The POC is shaped for later migration into a larger app, so the UI needs to depend on stable HTTP behavior rather than Node internals. The API can be reimplemented behind the same route names later, while the React console keeps its mental model.

The boundary also makes risk easier to reason about. Filesystem mutation, packaging, provider selection, and trace persistence stay server-side. The frontend asks for operations; it does not own the operations.

## The Console: Dense, Work-Focused, And Immediate

The first screen is the tool.

There is no landing page, no marketing intro, and no fake dashboard. The UI opens directly into an operator console:

- Left: local skill library with validation status.
- Center: bundle editor with tabs for `SKILL.md`, scripts, examples, and templates.
- Right: operations for package, upload, version creation, local run, and hosted run.
- Bottom: run console with recent traces.

React Query handles server state and invalidation. The selected skill drives the editor, packaging, upload, and run flows. Mock mode appears as provider status rather than a separate app state.

This makes the UI feel like a control surface. You can start with a sample skill, change the manifest or helper files, package it, mock-upload it, create a version, trigger it, and see the trace without switching contexts.

## Demo: The Workflow In Action

The recorded UI demo belongs here.

![GIF placeholder: Agent Skills Console demo showing the local skill library, bundle editor, package/upload/version operations, local and hosted trigger buttons, and run trace output.](TODO-replace-with-recorded-ui-demo.gif)

What the reader should notice in the GIF:

1. The workflow starts with a local skill, not an abstract provider object.
2. Editing happens inside the bundle, but saves go through validation and backup logic.
3. Packaging, upload, and version creation are separate actions, which mirrors how deployable artifacts should move.
4. Local and hosted trigger flows share one console, so the operator can compare behavior.
5. The run console records what happened without exposing raw secrets.

What this proves is intentionally modest: the POC has a working operator flow for moving a skill from local files through package, upload or mock upload, versioning, execution, and trace inspection. It does not prove production scale, marketplace governance, or long-term hosting behavior.

That modesty matters. A good POC should prove the next architectural decision, not pretend it has solved every future problem.

## Two Sample Skills Are Enough

The repo includes two deliberately small bundles:

- `basic-math`, which uses a helper script for deterministic arithmetic checks.
- `csv-insights`, which summarizes small CSV snippets into concise operational observations.

These are not flashy examples, and that is useful. They make the lifecycle visible without burying the console under domain complexity.

For example, `basic-math` includes a manifest, examples, a template, and a script command:

```sh
node scripts/calculate.mjs add 144 377
node scripts/calculate.mjs triangle-area 9 13
```

The skill body explains when to use the helper, when not to use it, and what output shape to expect. That gives the console enough structure to exercise editing, packaging, and running without inventing a large demo domain.

## What I Would Reuse In Another Project

If I were bringing this pattern into a production application, I would keep five ideas.

First, keep the skill format strict. A permissive manifest parser feels friendly early on, but strict validation is what keeps the rest of the system predictable.

Second, treat local editing as a privileged mutation path. Use safe path resolution, reject symlinks, back up before writes, save atomically, validate after writes, and roll back on failure.

Third, separate mock mode from real provider mode without changing the UI workflow. Developers should be able to package, upload, version, and run without burning real API calls or requiring credentials on day one.

Fourth, make traces redacted by default. The trace code in this POC redacts keys matching API keys, authorization, credentials, passwords, secrets, and tokens. That is the right default posture for an operations console.

Fifth, design the UI around the lifecycle. A textarea plus a run button is not enough. Operators need to see state: local validity, latest package, hosted skill id, version, provider mode, prompt, response, and trace history.

## Where I Would Be Careful

This POC also points to boundaries I would not casually cross.

I would not turn this into an arbitrary user-submitted skill marketplace without a separate trust and review model. Skill content is instruction content, and instruction content can shape tool behavior.

I would not enable broad network access by default. The design notes explicitly keep network access out of the initial scope unless a user adds it later.

I would not treat mock success as proof that hosted execution will behave identically. Mock mode proves the application workflow. Real provider mode still needs provider-level validation, credentials, and environment-specific testing.

And I would not let the frontend own filesystem decisions. The UI should remain an operator surface; the API and core package should remain the enforcement boundary.

## The Takeaway

The most useful part of this POC is not that it can edit a skill file.

It is that it turns skills into a managed lifecycle:

```text
local bundle -> validated edit -> package -> upload -> version -> run -> trace
```

That lifecycle is what makes the stack feel practical. TypeScript gives the project a shared language across core, API, and UI. Express provides a narrow migration-friendly boundary. Next.js and React Query make the operator console responsive without coupling it to backend internals. The OpenAI provider adapter keeps real and mock execution behind one contract.

The result is a small but serious shape for adopting Agent Skills: not a pile of markdown, not a one-off demo, but a console that treats instruction bundles like artifacts worth validating, packaging, versioning, and observing.

That is the difference between trying a feature and learning how to operate it.

## Publishing Notes

- Replace `TODO-replace-with-recorded-ui-demo.gif` with the recorded GIF from the UI app before publishing.
- Source repo link is intentionally omitted because this workspace has no detected Git remote.
- No production usage, user metrics, performance benchmarks, or public deployment claims are made in this draft.
- Verification from this workspace: `env -u OPENAI_API_KEY npm test` passed 35 tests, and `env -u OPENAI_API_KEY npm run build` completed successfully.
