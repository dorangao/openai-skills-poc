import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FileSkillRegistry } from "../src/index.js";

const roots: string[] = [];

async function createProjectFixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "skill-registry-"));
  roots.push(root);
  await mkdir(join(root, "skills", "basic-math", "scripts"), { recursive: true });
  await mkdir(join(root, "skills", "csv-insights", "examples"), { recursive: true });
  await writeFile(
    join(root, "skills", "basic-math", "SKILL.md"),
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
  await writeFile(join(root, "skills", "basic-math", "scripts", "calculate.mjs"), "console.log(1);\n", "utf8");
  await writeFile(
    join(root, "skills", "csv-insights", "SKILL.md"),
    [
      "---",
      "name: csv-insights",
      "description: Summarize small CSV snippets.",
      "---",
      "",
      "# CSV Insights"
    ].join("\n"),
    "utf8"
  );
  await writeFile(join(root, "skills", "csv-insights", "examples", "summary.md"), "# Summary\n", "utf8");
  return root;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("FileSkillRegistry", () => {
  it("lists valid local skills sorted by name", async () => {
    const rootDir = await createProjectFixture();
    const registry = new FileSkillRegistry({ rootDir });

    const skills = await registry.listSkills();

    expect(skills.map((skill) => skill.name)).toEqual(["basic-math", "csv-insights"]);
    expect(skills[0]).toMatchObject({
      name: "basic-math",
      description: "Perform deterministic arithmetic checks.",
      valid: true
    });
  });

  it("loads one skill with manifest, body, directory, and relative files", async () => {
    const rootDir = await createProjectFixture();
    const registry = new FileSkillRegistry({ rootDir });

    const skill = await registry.getSkill("basic-math");

    expect(skill.manifest.name).toBe("basic-math");
    expect(skill.body).toContain("Use when exact arithmetic is needed.");
    expect(skill.directory).toBe(join(rootDir, "skills", "basic-math"));
    expect(skill.files.map((file) => file.path)).toEqual(["SKILL.md", "scripts/calculate.mjs"]);
  });

  it("creates a starter skill bundle", async () => {
    const rootDir = await createProjectFixture();
    const registry = new FileSkillRegistry({ rootDir });

    const created = await registry.createSkill({
      name: "release-notes",
      description: "Draft concise release notes from merged changes."
    });

    expect(created.manifest.name).toBe("release-notes");
    await expect(readFile(join(rootDir, "skills", "release-notes", "SKILL.md"), "utf8")).resolves.toContain(
      "Draft concise release notes"
    );
  });

  it("rejects creating a skill that already exists", async () => {
    const rootDir = await createProjectFixture();
    const registry = new FileSkillRegistry({ rootDir });

    await expect(
      registry.createSkill({
        name: "basic-math",
        description: "Duplicate."
      })
    ).rejects.toThrow("Skill already exists: basic-math");
  });

  it("rejects unsafe skill names before touching the filesystem", async () => {
    const rootDir = await createProjectFixture();
    const registry = new FileSkillRegistry({ rootDir });

    await expect(
      registry.createSkill({
        name: "../escape",
        description: "Unsafe."
      })
    ).rejects.toThrow("Invalid skill name");
  });
});

