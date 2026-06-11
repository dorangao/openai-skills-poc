import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findSkillManifestFile, parseSkillMarkdown, selectSkillManifestFilename } from "../src/index.js";

const roots: string[] = [];

async function tempDir(prefix: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), prefix));
  roots.push(root);
  return root;
}

afterEach(async () => {
  const { rm } = await import("node:fs/promises");
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("parseSkillMarkdown", () => {
  it("parses front matter and body from a valid SKILL.md", () => {
    const parsed = parseSkillMarkdown(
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
      "SKILL.md"
    );

    expect(parsed).toEqual({
      filename: "SKILL.md",
      manifest: {
        name: "basic-math",
        description: "Perform deterministic arithmetic checks."
      },
      body: "# Basic Math\n\nUse when exact arithmetic is needed."
    });
  });

  it("rejects markdown without front matter", () => {
    expect(() => parseSkillMarkdown("# Missing front matter", "SKILL.md")).toThrow(
      "SKILL.md must start with YAML front matter"
    );
  });

  it("rejects missing required front matter fields", () => {
    expect(() =>
      parseSkillMarkdown(["---", "name: missing-description", "---", "", "# Skill"].join("\n"), "SKILL.md")
    ).toThrow("description");
  });

  it("rejects unsafe skill names", () => {
    expect(() =>
      parseSkillMarkdown(
        ["---", "name: ../bad", "description: Unsafe directory name.", "---", "", "# Bad"].join("\n"),
        "SKILL.md"
      )
    ).toThrow("name");
  });
});

describe("findSkillManifestFile", () => {
  it("finds SKILL.md case-insensitively", async () => {
    const root = await tempDir("skill-manifest-");
    await writeFile(join(root, "skill.md"), "---\nname: lower\ndescription: Lowercase manifest.\n---\n", "utf8");

    await expect(findSkillManifestFile(root)).resolves.toBe(join(root, "skill.md"));
  });

  it("rejects duplicate manifest filenames case-insensitively", () => {
    expect(() => selectSkillManifestFilename(["SKILL.md", "skill.md"])).toThrow(
      "Exactly one SKILL.md file is allowed"
    );
  });

  it("rejects bundles with no manifest file", async () => {
    const root = await tempDir("skill-manifest-");
    await mkdir(join(root, "examples"));

    await expect(findSkillManifestFile(root)).rejects.toThrow("Skill bundle must include SKILL.md");
  });
});
