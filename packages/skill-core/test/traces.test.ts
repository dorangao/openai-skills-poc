import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { appendRunTrace, listRunTraces } from "../src/index.js";

const roots: string[] = [];

async function tempRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "skill-traces-"));
  roots.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("run traces", () => {
  it("redacts sensitive request and response fields", async () => {
    const rootDir = await tempRoot();

    const trace = await appendRunTrace({
      rootDir,
      mode: "hosted",
      skillName: "basic-math",
      request: {
        prompt: "calculate",
        api_key: "sk-secret",
        nested: { authorization: "Bearer token" }
      },
      response: {
        outputText: "ok",
        token: "secret-token"
      }
    });
    const traces = await listRunTraces({ rootDir });

    expect(trace.request).toMatchObject({
      prompt: "calculate",
      api_key: "[redacted]",
      nested: { authorization: "[redacted]" }
    });
    expect(traces[0].response).toMatchObject({
      outputText: "ok",
      token: "[redacted]"
    });
  });

  it("lists most recent traces first", async () => {
    const rootDir = await tempRoot();
    await appendRunTrace({ rootDir, mode: "local", request: { prompt: "first" } });
    await appendRunTrace({ rootDir, mode: "hosted", request: { prompt: "second" } });

    const traces = await listRunTraces({ rootDir });

    expect(traces.map((trace) => trace.mode)).toEqual(["hosted", "local"]);
  });
});

