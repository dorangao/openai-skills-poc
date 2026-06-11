import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import { loadRuntimeEnv } from "../src/env.js";

const originalMockMode = process.env.SKILLS_MOCK_MODE;
const originalApiKey = process.env.OPENAI_API_KEY;

afterEach(() => {
  restoreEnv("SKILLS_MOCK_MODE", originalMockMode);
  restoreEnv("OPENAI_API_KEY", originalApiKey);
});

describe("loadRuntimeEnv", () => {
  it("loads .env.local into the API process environment", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "skills-env-"));
    await writeFile(join(rootDir, ".env.local"), "SKILLS_MOCK_MODE=0\nOPENAI_API_KEY=test-key\n");
    delete process.env.SKILLS_MOCK_MODE;
    delete process.env.OPENAI_API_KEY;

    loadRuntimeEnv(rootDir);

    expect(process.env.SKILLS_MOCK_MODE).toBe("0");
    expect(process.env.OPENAI_API_KEY).toBe("test-key");
  });

  it("keeps explicitly exported environment values over .env.local", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "skills-env-"));
    await writeFile(join(rootDir, ".env.local"), "SKILLS_MOCK_MODE=1\nOPENAI_API_KEY=file-key\n");
    process.env.SKILLS_MOCK_MODE = "0";
    process.env.OPENAI_API_KEY = "exported-key";

    loadRuntimeEnv(rootDir);

    expect(process.env.SKILLS_MOCK_MODE).toBe("0");
    expect(process.env.OPENAI_API_KEY).toBe("exported-key");
  });
});

function restoreEnv(name: "SKILLS_MOCK_MODE" | "OPENAI_API_KEY", value: string | undefined) {
  if (value === undefined) {
    delete process.env[name];
    return;
  }
  process.env[name] = value;
}
