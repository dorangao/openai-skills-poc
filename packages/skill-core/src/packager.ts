import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { zipSync } from "fflate";
import { FileSkillRegistry, resolveProjectRoot, type LoadedSkill } from "./registry.js";

export interface SkillPackagerOptions {
  rootDir?: string;
  dataDir?: string;
}

export interface SkillPackageResult {
  skillName: string;
  zipPath: string;
  bytes: number;
  files: string[];
}

export class SkillPackager {
  private readonly rootDir?: string;
  private readonly dataDir: string;

  constructor(options: SkillPackagerOptions = {}) {
    this.rootDir = options.rootDir;
    this.dataDir = options.dataDir ?? join(resolveProjectRoot(options.rootDir), ".data");
  }

  async packageSkill(skillName: string): Promise<SkillPackageResult> {
    const skill = await new FileSkillRegistry({ rootDir: this.rootDir }).getSkill(skillName);
    const packageDir = join(this.dataDir, "packages");
    await mkdir(packageDir, { recursive: true });

    const entries = await this.buildZipEntries(skill);
    const archive = zipSync(entries);
    const zipPath = join(packageDir, `${skillName}-${new Date().toISOString().replace(/[:.]/g, "-")}.zip`);
    await writeFile(zipPath, archive);

    return {
      skillName,
      zipPath,
      bytes: archive.byteLength,
      files: Object.keys(entries).sort()
    };
  }

  private async buildZipEntries(skill: LoadedSkill): Promise<Record<string, Uint8Array>> {
    const entries: Record<string, Uint8Array> = {};
    for (const file of skill.files) {
      entries[`${skill.name}/${file.path}`] = new Uint8Array(await readFile(join(skill.directory, file.path)));
    }
    return entries;
  }
}

