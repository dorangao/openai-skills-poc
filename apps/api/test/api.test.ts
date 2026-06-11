import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const roots: string[] = [];

async function createProjectFixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "skills-api-"));
  roots.push(root);
  const skillDir = join(root, "skills", "basic-math");
  await mkdir(join(skillDir, "scripts"), { recursive: true });
  await writeFile(
    join(skillDir, "SKILL.md"),
    [
      "---",
      "name: basic-math",
      "description: Perform deterministic arithmetic checks.",
      "---",
      "",
      "# Basic Math",
      "",
      "Use when exact arithmetic is needed."
    ].join("\n"),
    "utf8"
  );
  await writeFile(join(skillDir, "scripts", "calculate.mjs"), "console.log(1);\n", "utf8");
  return root;
}

describe("OpenAI Skills API", () => {
  let rootDir: string;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    rootDir = await createProjectFixture();
    app = createApp({ rootDir, mockMode: true });
  });

  afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  it("serves health and lists local skills", async () => {
    await request(app).get("/api/healthz").expect(200, { ok: true, provider: "mock" });

    const response = await request(app).get("/api/skills").expect(200);

    expect(response.body.skills[0]).toMatchObject({
      name: "basic-math",
      description: "Perform deterministic arithmetic checks.",
      valid: true
    });
  });

  it("creates a starter skill and loads it by name", async () => {
    const createResponse = await request(app)
      .post("/api/skills")
      .send({ name: "release-notes", description: "Draft concise release notes." })
      .expect(201);

    expect(createResponse.body.skill.name).toBe("release-notes");

    const getResponse = await request(app).get("/api/skills/release-notes").expect(200);
    expect(getResponse.body.skill.body).toContain("Follow the skill-specific process");
  });

  it("loads editor files, saves one file, and restores the latest backup", async () => {
    const editorResponse = await request(app).get("/api/skills/basic-math/editor").expect(200);
    expect(editorResponse.body.files.map((file: { path: string }) => file.path)).toContain("SKILL.md");

    await request(app)
      .put("/api/skills/basic-math/files")
      .send({ path: "scripts/calculate.mjs", content: "console.log(2);\n" })
      .expect(200);
    await expect(readFile(join(rootDir, "skills", "basic-math", "scripts", "calculate.mjs"), "utf8")).resolves.toBe(
      "console.log(2);\n"
    );

    await request(app)
      .post("/api/skills/basic-math/restore")
      .send({ path: "scripts/calculate.mjs" })
      .expect(200);
    await expect(readFile(join(rootDir, "skills", "basic-math", "scripts", "calculate.mjs"), "utf8")).resolves.toBe(
      "console.log(1);\n"
    );
  });

  it("packages, uploads, versions, and lists hosted skills in mock mode", async () => {
    const packageResponse = await request(app).post("/api/skills/basic-math/package").expect(200);
    expect(packageResponse.body.package.zipPath).toContain("basic-math");

    const uploadResponse = await request(app)
      .post("/api/openai/skills/upload")
      .send({ skillName: "basic-math", zipPath: packageResponse.body.package.zipPath })
      .expect(200);
    expect(uploadResponse.body.skill).toMatchObject({ id: "skill_mock_basic-math", mock: true });

    await request(app)
      .post("/api/openai/skills/skill_mock_basic-math/versions")
      .send({ zipPath: packageResponse.body.package.zipPath, makeDefault: true })
      .expect(200);

    const listResponse = await request(app).get("/api/openai/skills").expect(200);
    expect(listResponse.body.skills[0]).toMatchObject({ id: "skill_mock_basic-math", latest_version: 2 });
  });

  it("runs local and hosted skills in mock mode and records traces", async () => {
    const localResponse = await request(app)
      .post("/api/runs/local")
      .send({ model: "gpt-5.5", skillName: "basic-math", prompt: "Use basic math" })
      .expect(200);
    expect(localResponse.body.result.outputText).toContain("[mock:local] basic-math");

    const hostedResponse = await request(app)
      .post("/api/runs/hosted")
      .send({ model: "gpt-5.5", skillId: "skill_mock_basic-math", version: 2, prompt: "Use hosted skill" })
      .expect(200);
    expect(hostedResponse.body.result.outputText).toContain("[mock:hosted] skill_mock_basic-math@2");

    const tracesResponse = await request(app).get("/api/runs").expect(200);
    expect(tracesResponse.body.traces.map((trace: { mode: string }) => trace.mode)).toEqual(["hosted", "local"]);
  });

  it("returns JSON client errors for invalid payloads", async () => {
    const response = await request(app).post("/api/skills").send({ name: "../bad", description: "Bad" }).expect(400);

    expect(response.body.error).toContain("Invalid skill name");
  });
});

