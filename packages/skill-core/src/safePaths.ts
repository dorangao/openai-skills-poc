import { lstat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { validateSkillName } from "./manifest.js";

export function skillDirectory(skillsDir: string, skillName: string): string {
  validateSkillName(skillName);
  const directory = resolve(skillsDir, skillName);
  const pathFromSkillsDir = relative(skillsDir, directory);
  if (pathFromSkillsDir === "" || pathFromSkillsDir.startsWith("..") || isAbsolute(pathFromSkillsDir)) {
    throw new Error(`Invalid skill name: ${skillName}`);
  }
  return directory;
}

export function safeSkillPath(skillsDir: string, skillName: string, filePath: string): string {
  if (isAbsolute(filePath) || filePath.includes("\\") || filePath.trim().length === 0) {
    throw new Error(`unsafe skill path: ${filePath}`);
  }

  const baseDir = skillDirectory(skillsDir, skillName);
  const resolvedPath = resolve(baseDir, filePath);
  const pathFromBase = relative(baseDir, resolvedPath);
  if (pathFromBase === "" || pathFromBase.startsWith("..") || isAbsolute(pathFromBase)) {
    throw new Error(`unsafe skill path: ${filePath}`);
  }
  return resolvedPath;
}

export async function safeExistingSkillPath(
  skillsDir: string,
  skillName: string,
  filePath: string
): Promise<string> {
  const resolvedPath = safeSkillPath(skillsDir, skillName, filePath);
  await rejectSymlinkInPath(skillsDir, skillName, resolvedPath, filePath);
  return resolvedPath;
}

export async function rejectSymlinkInPath(
  skillsDir: string,
  skillName: string,
  resolvedPath: string,
  originalPath: string
): Promise<void> {
  const baseDir = skillDirectory(skillsDir, skillName);
  let currentPath = baseDir;

  if ((await lstat(currentPath)).isSymbolicLink()) {
    throw new Error(`unsafe skill path: ${originalPath}`);
  }

  const pathFromBase = relative(baseDir, resolvedPath);
  for (const segment of pathFromBase.split("/").filter(Boolean)) {
    currentPath = join(currentPath, segment);
    if ((await lstat(currentPath)).isSymbolicLink()) {
      throw new Error(`unsafe skill path: ${originalPath}`);
    }
  }
}

