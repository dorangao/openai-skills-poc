import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { FileSkillRegistry, resolveProjectRoot, resolveSkillsDir, type LoadedSkill } from "./registry.js";
import { safeExistingSkillPath } from "./safePaths.js";

export interface SkillEditorStoreOptions {
  rootDir?: string;
  skillsDir?: string;
  dataDir?: string;
}

export interface EditableSkillFile {
  path: string;
  content: string;
}

export interface SkillEditorPayload {
  skillName: string;
  files: EditableSkillFile[];
}

const mutationLocks = new Map<string, Promise<void>>();

async function withMutationLock<T>(lockKey: string, operation: () => Promise<T>): Promise<T> {
  const previous = mutationLocks.get(lockKey) ?? Promise.resolve();
  let releaseCurrent!: () => void;
  const current = new Promise<void>((resolveCurrent) => {
    releaseCurrent = resolveCurrent;
  });
  const queued = previous.catch(() => undefined).then(() => current);
  mutationLocks.set(lockKey, queued);

  await previous.catch(() => undefined);

  try {
    return await operation();
  } finally {
    releaseCurrent();
    if (mutationLocks.get(lockKey) === queued) {
      mutationLocks.delete(lockKey);
    }
  }
}

export class SkillEditorStore {
  private readonly rootDir?: string;
  private readonly skillsDir: string;
  private readonly dataDir: string;
  private backupSequence = 0;

  constructor(options: SkillEditorStoreOptions = {}) {
    this.rootDir = options.rootDir;
    this.skillsDir = resolveSkillsDir(options.rootDir, options.skillsDir);
    this.dataDir = options.dataDir ?? join(resolveProjectRoot(options.rootDir), ".data");
  }

  async getEditor(skillName: string): Promise<SkillEditorPayload> {
    const skill = await this.registry().getSkill(skillName);
    const files = await Promise.all(
      skill.files.map(async (file) => ({
        path: file.path,
        content: await readFile(await safeExistingSkillPath(this.skillsDir, skillName, file.path), "utf8")
      }))
    );
    return { skillName: skill.name, files };
  }

  async saveFile(skillName: string, filePath: string, content: string): Promise<{ file: EditableSkillFile }> {
    return this.withSkillMutationLock(skillName, async () =>
      this.replaceAndValidateLocked(skillName, filePath, content, () => ({
        file: { path: filePath, content }
      }))
    );
  }

  async restoreLatest(skillName: string, filePath: string): Promise<{ restored: string; content: string }> {
    return this.withSkillMutationLock(skillName, async () => {
      const backupDir = this.backupDir(skillName, filePath);
      let backups: string[];
      try {
        backups = (await readdir(backupDir)).sort();
      } catch (error) {
        if (error instanceof Error && "code" in error && (error as { code?: unknown }).code === "ENOENT") {
          throw new Error(`No backups found for ${filePath}`);
        }
        throw error;
      }
      if (backups.length === 0) {
        throw new Error(`No backups found for ${filePath}`);
      }

      const content = await readFile(join(backupDir, backups[backups.length - 1]), "utf8");
      return this.replaceAndValidateLocked(skillName, filePath, content, () => ({
        restored: filePath,
        content
      }));
    });
  }

  private registry(): FileSkillRegistry {
    return new FileSkillRegistry({ rootDir: this.rootDir, skillsDir: this.skillsDir });
  }

  private async replaceAndValidateLocked<T>(
    skillName: string,
    filePath: string,
    content: string,
    result: (skill: LoadedSkill) => T
  ): Promise<T> {
    await this.assertEditableFile(skillName, filePath);
    const absolutePath = await safeExistingSkillPath(this.skillsDir, skillName, filePath);
    const original = await readFile(absolutePath, "utf8");

    await this.writeBackup(skillName, filePath, original);
    await this.writeAtomically(absolutePath, content);

    try {
      const skill = await this.registry().getSkill(skillName);
      return result(skill);
    } catch (error) {
      await this.writeAtomically(absolutePath, original);
      throw error;
    }
  }

  private async assertEditableFile(skillName: string, filePath: string): Promise<void> {
    const skill = await this.registry().getSkill(skillName);
    if (!skill.files.some((file) => file.path === filePath)) {
      await safeExistingSkillPath(this.skillsDir, skillName, filePath);
      throw new Error(`File is not editable: ${filePath}`);
    }
  }

  private async withSkillMutationLock<T>(skillName: string, operation: () => Promise<T>): Promise<T> {
    return withMutationLock(`skill:${skillName}`, operation);
  }

  private async writeBackup(skillName: string, filePath: string, content: string): Promise<void> {
    const dir = this.backupDir(skillName, filePath);
    await mkdir(dir, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const sequence = String(++this.backupSequence).padStart(6, "0");
    await writeFile(join(dir, `${timestamp}-${sequence}-${randomUUID()}-${basename(filePath)}`), content, "utf8");
  }

  private backupDir(skillName: string, filePath: string): string {
    return join(this.dataDir, "backups", skillName, encodeURIComponent(filePath));
  }

  private async writeAtomically(absolutePath: string, content: string): Promise<void> {
    const tempPath = join(dirname(absolutePath), `.${basename(absolutePath)}.${randomUUID()}.tmp`);
    try {
      await writeFile(tempPath, content, "utf8");
      await rename(tempPath, absolutePath);
    } catch (error) {
      await rm(tempPath, { force: true });
      throw error;
    }
  }
}

