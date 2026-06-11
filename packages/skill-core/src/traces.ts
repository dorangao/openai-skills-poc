import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { resolveProjectRoot } from "./registry.js";

export type RunMode = "local" | "hosted";
export type JsonLike = null | boolean | number | string | JsonLike[] | { [key: string]: JsonLike };

export interface AppendRunTraceInput {
  rootDir?: string;
  dataDir?: string;
  mode: RunMode;
  skillName?: string;
  request: Record<string, unknown>;
  response?: Record<string, unknown>;
  error?: string;
}

export interface RunTrace {
  id: string;
  createdAt: string;
  mode: RunMode;
  skillName?: string;
  request: unknown;
  response?: unknown;
  error?: string;
}

export interface ListRunTracesInput {
  rootDir?: string;
  dataDir?: string;
  limit?: number;
}

export async function appendRunTrace(input: AppendRunTraceInput): Promise<RunTrace> {
  const trace: RunTrace = {
    id: `trace_${randomUUID()}`,
    createdAt: new Date().toISOString(),
    mode: input.mode,
    skillName: input.skillName,
    request: redactValue(input.request),
    response: input.response ? redactValue(input.response) : undefined,
    error: input.error
  };

  const tracesFile = runTracesFile(input);
  await mkdir(join(tracesFile, ".."), { recursive: true });
  await writeFile(tracesFile, `${JSON.stringify(trace)}\n`, { flag: "a" });
  return trace;
}

export async function listRunTraces(input: ListRunTracesInput = {}): Promise<RunTrace[]> {
  try {
    const raw = await readFile(runTracesFile(input), "utf8");
    return raw
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as RunTrace)
      .reverse()
      .slice(0, input.limit ?? 50);
  } catch (error) {
    if (error instanceof Error && "code" in error && (error as { code?: unknown }).code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

function runTracesFile(input: { rootDir?: string; dataDir?: string }): string {
  return join(input.dataDir ?? join(resolveProjectRoot(input.rootDir), ".data"), "runs", "traces.jsonl");
}

export function redactValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => redactValue(entry));
  }
  if (!value || typeof value !== "object") {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
      key,
      shouldRedactKey(key) ? "[redacted]" : redactValue(entry)
    ])
  );
}

function shouldRedactKey(key: string): boolean {
  return /api[_-]?key|authorization|credential|password|secret|token/i.test(key);
}

