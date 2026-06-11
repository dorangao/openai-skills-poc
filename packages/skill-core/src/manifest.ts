import { readdir } from "node:fs/promises";
import { join } from "node:path";
import YAML from "yaml";
import { z } from "zod";

const skillManifestSchema = z
  .object({
    name: z.string().min(1).regex(/^[a-z0-9][a-z0-9-]*$/),
    description: z.string().min(1)
  })
  .passthrough();

export interface SkillManifest {
  name: string;
  description: string;
}

export interface ParsedSkillMarkdown {
  manifest: SkillManifest;
  body: string;
  filename: string;
}

export function parseSkillMarkdown(content: string, filename: string): ParsedSkillMarkdown {
  const normalized = content.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    throw new Error(`${filename} must start with YAML front matter`);
  }

  const closingIndex = normalized.indexOf("\n---", 4);
  if (closingIndex === -1) {
    throw new Error(`${filename} must include closing YAML front matter`);
  }

  const frontMatter = normalized.slice(4, closingIndex);
  const bodyStart = normalized.slice(closingIndex).startsWith("\n---\n") ? closingIndex + 5 : closingIndex + 4;
  const body = normalized.slice(bodyStart).trim();
  const manifest = skillManifestSchema.parse(YAML.parse(frontMatter));

  return {
    filename,
    manifest: {
      name: manifest.name,
      description: manifest.description
    },
    body
  };
}

export async function findSkillManifestFile(directory: string): Promise<string> {
  const entries = await readdir(directory, { withFileTypes: true });
  const manifest = selectSkillManifestFilename(
    entries.filter((entry) => entry.isFile()).map((entry) => entry.name)
  );

  return join(directory, manifest);
}

export function selectSkillManifestFilename(filenames: string[]): string {
  const matches = filenames.filter((filename) => filename.toLowerCase() === "skill.md");
  if (matches.length === 0) {
    throw new Error("Skill bundle must include SKILL.md");
  }
  if (matches.length > 1) {
    throw new Error("Exactly one SKILL.md file is allowed");
  }

  return matches[0];
}

export function validateSkillName(name: string): void {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
    throw new Error(`Invalid skill name: ${name}`);
  }
}
