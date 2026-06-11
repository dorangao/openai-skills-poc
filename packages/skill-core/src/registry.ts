import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join, relative, resolve } from "node:path";
import { findSkillManifestFile, parseSkillMarkdown, validateSkillName, type SkillManifest } from "./manifest.js";

export interface LocalSkillFile {
  path: string;
  size: number;
}

export interface LocalSkillSummary {
  name: string;
  description: string;
  directory: string;
  manifestPath: string;
  valid: boolean;
  error?: string;
}

export interface LoadedSkill extends LocalSkillSummary {
  manifest: SkillManifest;
  body: string;
  files: LocalSkillFile[];
}

export interface CreateSkillInput {
  name: string;
  description: string;
}

export interface FileSkillRegistryOptions {
  rootDir?: string;
  skillsDir?: string;
}

export function resolveProjectRoot(rootDir?: string): string {
  return resolve(rootDir ?? process.env.SKILLS_PROJECT_ROOT ?? ".");
}

export function resolveSkillsDir(rootDir?: string, skillsDir?: string): string {
  return skillsDir ? resolve(skillsDir) : join(resolveProjectRoot(rootDir), "skills");
}

export class FileSkillRegistry {
  private readonly skillsDir: string;

  constructor(options: FileSkillRegistryOptions = {}) {
    this.skillsDir = resolveSkillsDir(options.rootDir, options.skillsDir);
  }

  async listSkills(): Promise<LocalSkillSummary[]> {
    const entries = await readdir(this.skillsDir, { withFileTypes: true });
    const skills = await Promise.all(
      entries
        .filter((entry) => entry.isDirectory())
        .map(async (entry) => {
          const directory = join(this.skillsDir, entry.name);
          try {
            const skill = await this.getSkill(entry.name);
            return {
              name: skill.manifest.name,
              description: skill.manifest.description,
              directory,
              manifestPath: skill.manifestPath,
              valid: true
            };
          } catch (error) {
            return {
              name: entry.name,
              description: "",
              directory,
              manifestPath: "",
              valid: false,
              error: error instanceof Error ? error.message : "Unknown skill validation error"
            };
          }
        })
    );
    return skills.sort((left, right) => left.name.localeCompare(right.name));
  }

  async getSkill(name: string): Promise<LoadedSkill> {
    validateSkillName(name);
    const directory = join(this.skillsDir, name);
    const manifestPath = await findSkillManifestFile(directory);
    const parsed = parseSkillMarkdown(await readFile(manifestPath, "utf8"), basename(manifestPath));

    if (parsed.manifest.name !== name) {
      throw new Error(`Skill name mismatch: requested ${name}, manifest declares ${parsed.manifest.name}`);
    }

    return {
      name: parsed.manifest.name,
      description: parsed.manifest.description,
      directory,
      manifestPath,
      valid: true,
      manifest: parsed.manifest,
      body: parsed.body,
      files: await this.listFiles(directory)
    };
  }

  async createSkill(input: CreateSkillInput): Promise<LoadedSkill> {
    validateSkillName(input.name);
    if (input.description.trim().length === 0) {
      throw new Error("Skill description is required");
    }

    const directory = join(this.skillsDir, input.name);
    await mkdir(this.skillsDir, { recursive: true });

    try {
      await mkdir(directory);
    } catch (error) {
      if (error instanceof Error && "code" in error && (error as { code?: unknown }).code === "EEXIST") {
        throw new Error(`Skill already exists: ${input.name}`);
      }
      throw error;
    }

    await writeFile(join(directory, "SKILL.md"), starterSkillMarkdown(input), "utf8");
    await mkdir(join(directory, "examples"));
    await writeFile(join(directory, "examples", "getting-started.md"), starterExampleMarkdown(input), "utf8");

    return this.getSkill(input.name);
  }

  private async listFiles(directory: string): Promise<LocalSkillFile[]> {
    const files: LocalSkillFile[] = [];

    async function visit(currentDirectory: string): Promise<void> {
      const entries = await readdir(currentDirectory, { withFileTypes: true });
      for (const entry of entries) {
        const absolutePath = join(currentDirectory, entry.name);
        if (entry.isDirectory()) {
          await visit(absolutePath);
          continue;
        }
        if (entry.isFile()) {
          const stats = await import("node:fs/promises").then(({ stat }) => stat(absolutePath));
          files.push({
            path: relative(directory, absolutePath).split("\\").join("/"),
            size: stats.size
          });
        }
      }
    }

    await visit(directory);
    return files.sort((left, right) => {
      const depthDelta = pathDepth(left.path) - pathDepth(right.path);
      if (depthDelta !== 0) {
        return depthDelta;
      }
      return left.path.toLowerCase().localeCompare(right.path.toLowerCase());
    });
  }
}

function pathDepth(filePath: string): number {
  return filePath.split("/").length;
}

function starterSkillMarkdown(input: CreateSkillInput): string {
  return [
    "---",
    `name: ${input.name}`,
    `description: ${input.description.trim()}`,
    "---",
    "",
    `# ${input.name}`,
    "",
    "Use this skill when the current workflow matches the description in the front matter.",
    "",
    "Do not use this skill for unrelated work or when the requested action needs tools not documented here.",
    "",
    "## Workflow",
    "",
    "1. Inspect the user request.",
    "2. Follow the skill-specific process.",
    "3. Verify the output before returning it."
  ].join("\n");
}

function starterExampleMarkdown(input: CreateSkillInput): string {
  return [
    `# ${input.name} Example`,
    "",
    "Input:",
    "",
    "```text",
    input.description.trim(),
    "```",
    "",
    "Expected:",
    "",
    "```text",
    "A concise result that follows the skill workflow.",
    "```"
  ].join("\n");
}
