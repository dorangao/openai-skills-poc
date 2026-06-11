import express, { type ErrorRequestHandler } from "express";
import {
  appendRunTrace,
  createSkillsProvider,
  FileSkillRegistry,
  MockSkillsProvider,
  SkillEditorStore,
  SkillPackager,
  type SkillsProvider
} from "@skills-poc/skill-core";

export interface CreateAppOptions {
  rootDir?: string;
  apiKey?: string;
  mockMode?: boolean;
  provider?: SkillsProvider;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();
  const registry = new FileSkillRegistry({ rootDir: options.rootDir });
  const editorStore = new SkillEditorStore({ rootDir: options.rootDir });
  const packager = new SkillPackager({ rootDir: options.rootDir });
  const provider = options.provider ?? createSkillsProvider(options);

  app.use(express.json({ limit: "2mb" }));

  app.get("/api/healthz", (_req, res) => {
    res.json({ ok: true, provider: provider instanceof MockSkillsProvider ? "mock" : "openai" });
  });

  app.get("/api/skills", async (_req, res, next) => {
    try {
      res.json({ skills: await registry.listSkills() });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/skills", async (req, res, next) => {
    try {
      const { name, description } = parseCreateSkillBody(req.body);
      res.status(201).json({ skill: await registry.createSkill({ name, description }) });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/skills/:name/editor", async (req, res, next) => {
    try {
      res.json(await editorStore.getEditor(req.params.name));
    } catch (error) {
      next(error);
    }
  });

  app.put("/api/skills/:name/files", async (req, res, next) => {
    try {
      const { path, content } = parseFileBody(req.body);
      res.json(await editorStore.saveFile(req.params.name, path, content));
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/skills/:name/restore", async (req, res, next) => {
    try {
      const { path } = parsePathBody(req.body);
      res.json(await editorStore.restoreLatest(req.params.name, path));
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/skills/:name/package", async (req, res, next) => {
    try {
      res.json({ package: await packager.packageSkill(req.params.name) });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/skills/:name", async (req, res, next) => {
    try {
      res.json({ skill: await registry.getSkill(req.params.name) });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/openai/skills", async (_req, res, next) => {
    try {
      res.json({ skills: await provider.listSkills() });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/openai/skills/upload", async (req, res, next) => {
    try {
      const { skillName, zipPath } = parseUploadBody(req.body);
      res.json({ skill: await provider.uploadSkillZip({ skillName, zipPath }) });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/openai/skills/:skillId/versions", async (req, res, next) => {
    try {
      const { zipPath, makeDefault } = parseVersionBody(req.body);
      res.json({
        version: await provider.createSkillVersion({
          skillId: req.params.skillId,
          zipPath,
          makeDefault
        })
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/runs/local", async (req, res, next) => {
    try {
      const { model, prompt, skillName } = parseLocalRunBody(req.body);
      const skill = await registry.getSkill(skillName);
      const result = await provider.runWithLocalSkill({
        model,
        prompt,
        skill: {
          name: skill.name,
          description: skill.description,
          path: skill.directory
        }
      });
      await appendRunTrace({
        rootDir: options.rootDir,
        mode: "local",
        skillName,
        request: { model, prompt, skillName },
        response: { outputText: result.outputText, responseId: result.responseId, mock: result.mock }
      });
      res.json({ result });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/runs/hosted", async (req, res, next) => {
    try {
      const { model, prompt, skillId, version } = parseHostedRunBody(req.body);
      const result = await provider.runWithHostedSkill({
        model,
        prompt,
        skill: {
          skill_id: skillId,
          version
        }
      });
      await appendRunTrace({
        rootDir: options.rootDir,
        mode: "hosted",
        skillName: skillId,
        request: { model, prompt, skillId, version },
        response: { outputText: result.outputText, responseId: result.responseId, mock: result.mock }
      });
      res.json({ result });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/runs", async (_req, res, next) => {
    try {
      const { listRunTraces } = await import("@skills-poc/skill-core");
      res.json({ traces: await listRunTraces({ rootDir: options.rootDir }) });
    } catch (error) {
      next(error);
    }
  });

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = classifyErrorStatus(error, message);
    res.status(status).json({ error: status === 500 ? "Internal server error" : message });
  };
  app.use(errorHandler);

  return app;
}

function parseCreateSkillBody(body: unknown): { name: string; description: string } {
  const record = requireRecord(body);
  if (typeof record.name !== "string" || typeof record.description !== "string") {
    throw httpError(400, "Request body must include string name and description");
  }
  return { name: record.name, description: record.description };
}

function parseFileBody(body: unknown): { path: string; content: string } {
  const record = requireRecord(body);
  if (typeof record.path !== "string" || typeof record.content !== "string") {
    throw httpError(400, "Request body must include string path and content");
  }
  return { path: record.path, content: record.content };
}

function parsePathBody(body: unknown): { path: string } {
  const record = requireRecord(body);
  if (typeof record.path !== "string") {
    throw httpError(400, "Request body must include string path");
  }
  return { path: record.path };
}

function parseUploadBody(body: unknown): { skillName: string; zipPath: string } {
  const record = requireRecord(body);
  if (typeof record.skillName !== "string" || typeof record.zipPath !== "string") {
    throw httpError(400, "Request body must include string skillName and zipPath");
  }
  return { skillName: record.skillName, zipPath: record.zipPath };
}

function parseVersionBody(body: unknown): { zipPath: string; makeDefault?: boolean } {
  const record = requireRecord(body);
  if (typeof record.zipPath !== "string") {
    throw httpError(400, "Request body must include string zipPath");
  }
  return { zipPath: record.zipPath, makeDefault: typeof record.makeDefault === "boolean" ? record.makeDefault : undefined };
}

function parseLocalRunBody(body: unknown): { model: string; prompt: string; skillName: string } {
  const record = requireRecord(body);
  if (typeof record.model !== "string" || typeof record.prompt !== "string" || typeof record.skillName !== "string") {
    throw httpError(400, "Request body must include string model, prompt, and skillName");
  }
  return { model: record.model, prompt: record.prompt, skillName: record.skillName };
}

function parseHostedRunBody(body: unknown): {
  model: string;
  prompt: string;
  skillId: string;
  version?: number | "latest";
} {
  const record = requireRecord(body);
  if (typeof record.model !== "string" || typeof record.prompt !== "string" || typeof record.skillId !== "string") {
    throw httpError(400, "Request body must include string model, prompt, and skillId");
  }
  if (record.version !== undefined && record.version !== "latest" && typeof record.version !== "number") {
    throw httpError(400, "version must be a number or latest");
  }
  return {
    model: record.model,
    prompt: record.prompt,
    skillId: record.skillId,
    version: record.version as number | "latest" | undefined
  };
}

function requireRecord(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Request body must be a JSON object");
  }
  return body as Record<string, unknown>;
}

function httpError(status: number, message: string): Error & { status: number } {
  const error = new Error(message) as Error & { status: number };
  error.status = status;
  return error;
}

function classifyErrorStatus(error: unknown, message: string): number {
  if (error && typeof error === "object" && typeof (error as { status?: unknown }).status === "number") {
    return (error as { status: number }).status;
  }
  const normalized = message.toLowerCase();
  if (
    normalized.includes("not found") ||
    normalized.includes("no backups found") ||
    normalized.includes("hosted skill not found")
  ) {
    return 404;
  }
  if (
    normalized.includes("invalid skill name") ||
    normalized.includes("unsafe skill path") ||
    normalized.includes("skill already exists") ||
    normalized.includes("request body") ||
    normalized.includes("skill name mismatch") ||
    normalized.includes("must include")
  ) {
    return normalized.includes("already exists") ? 409 : 400;
  }
  return 500;
}

