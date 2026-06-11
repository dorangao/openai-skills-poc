import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { SkillEditorStore } from "../src/index.js";

const roots: string[] = [];

async function createProjectFixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "skill-editor-"));
  roots.push(root);
  const skillDir = join(root, "skills", "basic-math");
  await mkdir(join(skillDir, "scripts"), { recursive: true });
  await mkdir(join(skillDir, "examples"), { recursive: true });
  await mkdir(join(skillDir, "templates"), { recursive: true });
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
  await writeFile(join(skillDir, "examples", "add.md"), "# Add\n", "utf8");
  await writeFile(join(skillDir, "templates", "result.md"), "# Result\n", "utf8");
  return root;
}

async function readSkillFile(rootDir: string, filePath: string): Promise<string> {
  return readFile(join(rootDir, "skills", "basic-math", filePath), "utf8");
}

async function backupFiles(rootDir: string, filePath: string): Promise<string[]> {
  return readdir(join(rootDir, ".data", "backups", "basic-math", encodeURIComponent(filePath)));
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("SkillEditorStore", () => {
  it("loads editable files with manifest first and supporting files after", async () => {
    const rootDir = await createProjectFixture();
    const store = new SkillEditorStore({ rootDir });

    const editor = await store.getEditor("basic-math");

    expect(editor.skillName).toBe("basic-math");
    expect(editor.files.map((file) => file.path)).toEqual([
      "SKILL.md",
      "examples/add.md",
      "scripts/calculate.mjs",
      "templates/result.md"
    ]);
    expect(editor.files[0].content).toContain("name: basic-math");
  });

  it("saves an existing editable file and backs up the previous content", async () => {
    const rootDir = await createProjectFixture();
    const store = new SkillEditorStore({ rootDir });
    const original = await readSkillFile(rootDir, "scripts/calculate.mjs");

    const result = await store.saveFile("basic-math", "scripts/calculate.mjs", "console.log(2);\n");

    expect(result.file).toEqual({ path: "scripts/calculate.mjs", content: "console.log(2);\n" });
    await expect(readSkillFile(rootDir, "scripts/calculate.mjs")).resolves.toBe("console.log(2);\n");
    const backups = await backupFiles(rootDir, "scripts/calculate.mjs");
    expect(backups).toHaveLength(1);
    await expect(
      readFile(
        join(rootDir, ".data", "backups", "basic-math", encodeURIComponent("scripts/calculate.mjs"), backups[0]),
        "utf8"
      )
    ).resolves.toBe(original);
  });

  it("rolls back an invalid SKILL.md save after validation fails", async () => {
    const rootDir = await createProjectFixture();
    const store = new SkillEditorStore({ rootDir });
    const original = await readSkillFile(rootDir, "SKILL.md");
    const invalid = original.replace("name: basic-math", "name: other-skill");

    await expect(store.saveFile("basic-math", "SKILL.md", invalid)).rejects.toThrow("Skill name mismatch");

    await expect(readSkillFile(rootDir, "SKILL.md")).resolves.toBe(original);
    await expect(backupFiles(rootDir, "SKILL.md")).resolves.toHaveLength(1);
  });

  it("restores the latest backup and revalidates the bundle", async () => {
    const rootDir = await createProjectFixture();
    const store = new SkillEditorStore({ rootDir });
    const original = await readSkillFile(rootDir, "templates/result.md");
    await store.saveFile("basic-math", "templates/result.md", "# Changed\n");

    const restored = await store.restoreLatest("basic-math", "templates/result.md");

    expect(restored).toEqual({ restored: "templates/result.md", content: original });
    await expect(readSkillFile(rootDir, "templates/result.md")).resolves.toBe(original);
  });

  it("rejects traversal-like file paths", async () => {
    const rootDir = await createProjectFixture();
    const store = new SkillEditorStore({ rootDir });

    await expect(store.saveFile("basic-math", "../outside.md", "bad")).rejects.toThrow("unsafe skill path");
  });

  it("rejects writes through symlinks inside the skill directory", async () => {
    const rootDir = await createProjectFixture();
    const outside = join(rootDir, "outside.md");
    await writeFile(outside, "outside\n", "utf8");
    await symlink(outside, join(rootDir, "skills", "basic-math", "linked.md"));
    const store = new SkillEditorStore({ rootDir });

    await expect(store.saveFile("basic-math", "linked.md", "changed\n")).rejects.toThrow("unsafe skill path");
    await expect(readFile(outside, "utf8")).resolves.toBe("outside\n");
  });
});

