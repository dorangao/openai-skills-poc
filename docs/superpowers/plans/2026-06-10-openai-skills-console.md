# OpenAI Skills Console Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local Next.js-style console and narrow API for creating, editing, packaging, uploading, versioning, and triggering OpenAI Agent Skills.

**Architecture:** Use a TypeScript npm workspace with `packages/skill-core` for reusable domain logic, `apps/api` for the HTTP boundary, and `apps/web` for the React operator console. Reuse safe file-store patterns from `llm-skills-poc`, but implement OpenAI-compatible `SKILL.md` parsing, zip packaging, and local/hosted Responses run adapters from scratch.

**Tech Stack:** Node.js 22, TypeScript, Express, Next.js 15, React 19, React Query, Vitest, Supertest, fflate, OpenAI Node SDK, Docker Compose.

---

## File Structure

- Create `package.json`, `package-lock.json`, `tsconfig.base.json`, `vitest.config.ts`, `.gitignore`, `.env.example`.
- Create `packages/skill-core/src/manifest.ts` for `SKILL.md` front matter parsing and validation.
- Create `packages/skill-core/src/registry.ts` for listing, loading, and creating local skill bundles.
- Create `packages/skill-core/src/safePaths.ts` for traversal and symlink-safe path helpers.
- Create `packages/skill-core/src/editorStore.ts` for safe editable reads, atomic writes, backups, restore, and mutation locks.
- Create `packages/skill-core/src/packager.ts` for zip packaging with one top-level folder.
- Create `packages/skill-core/src/provider.ts` for mock and real OpenAI skill providers.
- Create `packages/skill-core/src/traces.ts` for redacted run trace persistence.
- Create `apps/api/src/app.ts`, `apps/api/src/index.ts`, and route tests.
- Create `apps/web/src/app/page.tsx`, `apps/web/src/app/layout.tsx`, `apps/web/src/app/globals.css`, `apps/web/src/components/*`, and `apps/web/src/lib/api.ts`.
- Create `skills/basic-math/*` and `skills/csv-insights/*` as OpenAI-compatible sample bundles.
- Create `Dockerfile`, `docker-compose.yml`, and `README.md`.

## Task 1: Workspace Scaffold And Sample Skills

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `packages/skill-core/package.json`
- Create: `packages/skill-core/tsconfig.json`
- Create: `packages/skill-core/src/index.ts`
- Create: `apps/api/package.json`
- Create: `apps/api/tsconfig.json`
- Create: `apps/web/package.json`
- Create: `apps/web/tsconfig.json`
- Create: `skills/basic-math/SKILL.md`
- Create: `skills/basic-math/scripts/calculate.mjs`
- Create: `skills/basic-math/examples/add-and-area.md`
- Create: `skills/basic-math/templates/result.md`
- Create: `skills/csv-insights/SKILL.md`
- Create: `skills/csv-insights/examples/summary.md`

- [ ] **Step 1: Add workspace package files**

Use npm workspaces for `packages/*` and `apps/*`. Root scripts:

```json
{
  "scripts": {
    "build": "npm run build --workspaces --if-present",
    "test": "vitest run",
    "dev:api": "tsx apps/api/src/index.ts",
    "dev:web": "npm run dev --workspace @skills-poc/web"
  }
}
```

- [ ] **Step 2: Add sample OpenAI-compatible skill bundles**

Create `SKILL.md` files with front matter:

```markdown
---
name: basic-math
description: Perform deterministic arithmetic checks using the bundled helper script.
---

# Basic Math

Use when a workflow needs exact arithmetic verification. Do not use for symbolic math or statistical analysis.
```

- [ ] **Step 3: Install dependencies**

Run: `npm install`

Expected: a lockfile and workspace `node_modules` are created.

- [ ] **Step 4: Commit scaffold**

Run:

```sh
git add .
git commit -m "Scaffold OpenAI skills workspace"
```

## Task 2: Skill Manifest Parser And Registry

**Files:**
- Create: `packages/skill-core/src/manifest.ts`
- Create: `packages/skill-core/src/registry.ts`
- Create: `packages/skill-core/test/manifest.test.ts`
- Create: `packages/skill-core/test/registry.test.ts`
- Modify: `packages/skill-core/src/index.ts`

- [ ] **Step 1: Write failing parser tests**

Test valid `SKILL.md`, missing front matter, missing `name`, missing `description`, and duplicate case-insensitive manifests.

Run: `npm test -- packages/skill-core/test/manifest.test.ts`

Expected: FAIL because parser functions do not exist.

- [ ] **Step 2: Implement manifest parser**

Implement:

```ts
export interface SkillManifest {
  name: string;
  description: string;
}

export interface ParsedSkillMarkdown {
  manifest: SkillManifest;
  body: string;
  filename: string;
}
```

Add `parseSkillMarkdown(content, filename)` and `findSkillManifestFile(directory)`.

- [ ] **Step 3: Verify parser tests pass**

Run: `npm test -- packages/skill-core/test/manifest.test.ts`

Expected: PASS.

- [ ] **Step 4: Write failing registry tests**

Test listing sample skills, loading one skill with files, creating a starter skill, and rejecting existing skill creation.

Run: `npm test -- packages/skill-core/test/registry.test.ts`

Expected: FAIL because registry functions do not exist.

- [ ] **Step 5: Implement registry**

Implement `FileSkillRegistry` with `listSkills()`, `getSkill(name)`, and `createSkill(input)`.

- [ ] **Step 6: Verify registry tests pass and commit**

Run:

```sh
npm test -- packages/skill-core/test/manifest.test.ts packages/skill-core/test/registry.test.ts
git add packages/skill-core skills package.json package-lock.json tsconfig.base.json vitest.config.ts .gitignore .env.example
git commit -m "Add OpenAI skill registry"
```

## Task 3: Safe Editor Store

**Files:**
- Create: `packages/skill-core/src/safePaths.ts`
- Create: `packages/skill-core/src/editorStore.ts`
- Create: `packages/skill-core/test/editorStore.test.ts`
- Modify: `packages/skill-core/src/index.ts`

- [ ] **Step 1: Write failing editor-store tests**

Test editable file listing, valid file save, backup creation, rollback after invalid `SKILL.md`, restore latest backup, traversal rejection, and symlink rejection.

Run: `npm test -- packages/skill-core/test/editorStore.test.ts`

Expected: FAIL because `SkillEditorStore` does not exist.

- [ ] **Step 2: Implement safe path helpers**

Implement `safeSkillPath()`, `safeExistingSkillPath()`, and `rejectSymlinkInPath()` based on the proven `llm-skills-poc` pattern.

- [ ] **Step 3: Implement editor store**

Implement `getEditor(name)`, `saveFile(name, filePath, content)`, and `restoreLatest(name, filePath)`. Save must write a backup before replacing, write atomically, then reload the bundle and roll back on validation failure.

- [ ] **Step 4: Verify editor tests pass and commit**

Run:

```sh
npm test -- packages/skill-core/test/editorStore.test.ts
git add packages/skill-core
git commit -m "Add safe skill editor store"
```

## Task 4: Packaging, Provider, And Traces

**Files:**
- Create: `packages/skill-core/src/packager.ts`
- Create: `packages/skill-core/src/provider.ts`
- Create: `packages/skill-core/src/traces.ts`
- Create: `packages/skill-core/test/packager.test.ts`
- Create: `packages/skill-core/test/provider.test.ts`
- Create: `packages/skill-core/test/traces.test.ts`
- Modify: `packages/skill-core/src/index.ts`

- [ ] **Step 1: Write failing packaging tests**

Test that `packageSkillZip("basic-math")` creates a zip under `.data/packages/` with one top-level folder and includes `basic-math/SKILL.md`.

Run: `npm test -- packages/skill-core/test/packager.test.ts`

Expected: FAIL because packaging does not exist.

- [ ] **Step 2: Implement zip packaging**

Use `fflate` to zip the skill directory. Validate the bundle before packaging.

- [ ] **Step 3: Write failing provider and trace tests**

Test mock upload, version creation, local run, hosted run, list behavior, trace redaction for API keys/tokens/passwords, and persisted run ordering.

Run: `npm test -- packages/skill-core/test/provider.test.ts packages/skill-core/test/traces.test.ts`

Expected: FAIL because provider and trace functions do not exist.

- [ ] **Step 4: Implement provider and traces**

Implement `MockSkillsProvider`, `OpenAISkillsProvider`, `createSkillsProvider()`, `appendRunTrace()`, and `listRunTraces()`.

- [ ] **Step 5: Verify packaging/provider tests pass and commit**

Run:

```sh
npm test -- packages/skill-core/test/packager.test.ts packages/skill-core/test/provider.test.ts packages/skill-core/test/traces.test.ts
git add packages/skill-core
git commit -m "Add skill packaging and provider adapters"
```

## Task 5: API Service

**Files:**
- Create: `apps/api/src/app.ts`
- Create: `apps/api/src/index.ts`
- Create: `apps/api/test/api.test.ts`
- Modify: `apps/api/package.json`
- Modify: `apps/api/tsconfig.json`

- [ ] **Step 1: Write failing API tests**

Test `GET /api/healthz`, list skills, create skill, load editor, save file, restore file, package skill, mock upload, mock version creation, mock local run, mock hosted run, and list traces.

Run: `npm test -- apps/api/test/api.test.ts`

Expected: FAIL because API app does not exist.

- [ ] **Step 2: Implement Express app**

Wire the route contract from the design spec to `FileSkillRegistry`, `SkillEditorStore`, `SkillPackager`, `SkillsProvider`, and trace helpers.

- [ ] **Step 3: Verify API tests pass and commit**

Run:

```sh
npm test -- apps/api/test/api.test.ts
git add apps/api packages/skill-core
git commit -m "Add OpenAI skills API"
```

## Task 6: Next.js-Style React Console

**Files:**
- Create: `apps/web/src/app/layout.tsx`
- Create: `apps/web/src/app/page.tsx`
- Create: `apps/web/src/app/globals.css`
- Create: `apps/web/src/components/SkillsConsole.tsx`
- Create: `apps/web/src/components/SkillLibrary.tsx`
- Create: `apps/web/src/components/SkillEditor.tsx`
- Create: `apps/web/src/components/OperationsPanel.tsx`
- Create: `apps/web/src/components/RunConsole.tsx`
- Create: `apps/web/src/lib/api.ts`
- Create: `apps/web/src/lib/types.ts`
- Create: `apps/web/src/components/SkillsConsole.test.tsx`
- Modify: `apps/web/package.json`

- [ ] **Step 1: Write failing UI smoke test**

Test that the console renders library, editor, operations, and run console regions with mocked API calls.

Run: `npm test -- apps/web/src/components/SkillsConsole.test.tsx`

Expected: FAIL because components do not exist.

- [ ] **Step 2: Implement API client and components**

Use React Query for server state. Add working controls for refresh, create skill, save file, restore file, package, upload, create version, local run, hosted run, and trace refresh.

- [ ] **Step 3: Implement styling**

Use a dense operational layout: left library, central editor, right operations panel, and bottom run console. Use lucide icons for action buttons and accessible labels.

- [ ] **Step 4: Verify UI tests pass and commit**

Run:

```sh
npm test -- apps/web/src/components/SkillsConsole.test.tsx
git add apps/web
git commit -m "Add skills console UI"
```

## Task 7: Docker, Docs, And Full Verification

**Files:**
- Create: `Dockerfile`
- Create: `docker-compose.yml`
- Create: `README.md`
- Modify: `.env.example`

- [ ] **Step 1: Add Docker and docs**

Document local setup, mock mode, real OpenAI mode, API routes, UI workflow, and the later `que-agentic` migration boundary.

- [ ] **Step 2: Run full verification**

Run:

```sh
npm test
npm run build
```

Expected: all tests and builds pass.

- [ ] **Step 3: Run local API/web smoke**

Start dev services and verify:

```sh
curl http://localhost:3001/api/healthz
```

Open the web app and verify the main console renders and can package/upload/run in mock mode.

- [ ] **Step 4: Final commit**

Run:

```sh
git add .
git commit -m "Document and verify skills console"
```

## Self-Review Notes

- The plan covers the spec's parser, safe editing, package, upload, version, local run, hosted run, traces, Next.js-style UI, Docker, and docs requirements.
- The plan intentionally omits destructive skill deletion because the design said destructive actions should only appear when implemented with confirmation.
- The `que-agentic` port is documented as a boundary, not implemented in this repo.
