import type { HealthStatus, HostedSkill, LocalSkillSummary, PackageResult, RunTrace, SkillEditorPayload } from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? `Request failed with status ${response.status}`);
  }
  return body;
}

export const skillsApi = {
  health: async () => requestJson<HealthStatus>("/api/healthz"),
  listSkills: async () => requestJson<{ skills: LocalSkillSummary[] }>("/api/skills"),
  getEditor: async (skillName: string) => requestJson<SkillEditorPayload>(`/api/skills/${skillName}/editor`),
  createSkill: async (input: { name: string; description: string }) =>
    requestJson<{ skill: LocalSkillSummary }>("/api/skills", {
      method: "POST",
      body: JSON.stringify(input)
    }),
  saveFile: async (skillName: string, input: { path: string; content: string }) =>
    requestJson<{ file: { path: string; content: string } }>(`/api/skills/${skillName}/files`, {
      method: "PUT",
      body: JSON.stringify(input)
    }),
  restoreFile: async (skillName: string, path: string) =>
    requestJson<{ restored: string; content: string }>(`/api/skills/${skillName}/restore`, {
      method: "POST",
      body: JSON.stringify({ path })
    }),
  packageSkill: async (skillName: string) =>
    requestJson<{ package: PackageResult }>(`/api/skills/${skillName}/package`, { method: "POST" }),
  uploadSkill: async (input: { skillName: string; zipPath: string }) =>
    requestJson<{ skill: HostedSkill }>("/api/openai/skills/upload", {
      method: "POST",
      body: JSON.stringify(input)
    }),
  createVersion: async (skillId: string, input: { zipPath: string; makeDefault: boolean }) =>
    requestJson<{ version: { skill_id: string; version: number | string; mock?: boolean } }>(
      `/api/openai/skills/${skillId}/versions`,
      {
        method: "POST",
        body: JSON.stringify(input)
      }
    ),
  listHostedSkills: async () => requestJson<{ skills: HostedSkill[] }>("/api/openai/skills"),
  runLocal: async (input: { model: string; skillName: string; prompt: string }) =>
    requestJson<{ result: { outputText: string; mode: string; mock?: boolean } }>("/api/runs/local", {
      method: "POST",
      body: JSON.stringify(input)
    }),
  runHosted: async (input: { model: string; skillId: string; version?: number | "latest"; prompt: string }) =>
    requestJson<{ result: { outputText: string; mode: string; mock?: boolean } }>("/api/runs/hosted", {
      method: "POST",
      body: JSON.stringify(input)
    }),
  listRuns: async () => requestJson<{ traces: RunTrace[] }>("/api/runs")
};
