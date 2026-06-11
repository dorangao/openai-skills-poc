import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { afterEach, describe, expect, it } from "vitest";
import { SkillPackager } from "../src/index.js";

const roots: string[] = [];

async function createProjectFixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "skill-packager-"));
  roots.push(root);
  const skillDir = join(root, "skills", "basic-math");
  await mkdir(join(skillDir, "scripts"), { recursive: true });
  await writeFile(
    join(skillDir, "SKILL.md"),
    "---\nname: basic-math\ndescription: Perform deterministic arithmetic checks.\n---\n\n# Basic Math\n",
    "utf8"
  );
  await writeFile(join(skillDir, "scripts", "calculate.mjs"), "console.log(1);\n", "utf8");
  return root;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("SkillPackager", () => {
  it("creates a zip with one top-level skill folder", async () => {
    const rootDir = await createProjectFixture();
    const packager = new SkillPackager({ rootDir });

    const result = await packager.packageSkill("basic-math");

    expect(result.skillName).toBe("basic-math");
    expect(result.zipPath).toContain(".data/packages/basic-math");
    expect(result.bytes).toBeGreaterThan(0);

    const zip = unzipSync(new Uint8Array(await readFile(result.zipPath)));
    expect(Object.keys(zip).sort()).toEqual(["basic-math/SKILL.md", "basic-math/scripts/calculate.mjs"]);
  });
});

