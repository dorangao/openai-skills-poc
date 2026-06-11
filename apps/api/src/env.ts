import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadEnvFile } from "node:process";

export function loadRuntimeEnv(rootDir = process.cwd()) {
  const localEnvPath = join(rootDir, ".env.local");
  if (existsSync(localEnvPath)) {
    loadEnvFile(localEnvPath);
  }
}
