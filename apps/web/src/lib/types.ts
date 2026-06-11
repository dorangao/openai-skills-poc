export interface LocalSkillSummary {
  name: string;
  description: string;
  valid: boolean;
  error?: string;
}

export interface EditableSkillFile {
  path: string;
  content: string;
}

export interface SkillEditorPayload {
  skillName: string;
  files: EditableSkillFile[];
}

export interface HostedSkill {
  id: string;
  name: string;
  default_version: number | string;
  latest_version: number | string;
  mock?: boolean;
}

export interface RunTrace {
  id: string;
  createdAt: string;
  mode: "local" | "hosted";
  skillName?: string;
  request: Record<string, unknown>;
  response?: Record<string, unknown>;
  error?: string;
}

export interface PackageResult {
  skillName: string;
  zipPath: string;
  bytes: number;
  files: string[];
}

export interface HealthStatus {
  ok: boolean;
  provider: "mock" | "openai";
}
