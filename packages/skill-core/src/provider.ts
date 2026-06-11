import { exec, type ExecException } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { promisify } from "node:util";
import OpenAI from "openai";
import { resolveProjectRoot } from "./registry.js";

const execAsync = promisify(exec);

export interface HostedSkill {
  id: string;
  object: "skill";
  name: string;
  description: string;
  created_at: number;
  default_version: number | string;
  latest_version: number | string;
  mock?: boolean;
}

export interface HostedSkillVersion {
  skill_id: string;
  version: number | string;
  object: "skill.version";
  created_at: number;
  mock?: boolean;
}

export interface UploadSkillZipInput {
  zipPath: string;
  skillName: string;
}

export interface CreateSkillVersionInput {
  skillId: string;
  zipPath: string;
  makeDefault?: boolean;
}

export interface LocalRunRequest {
  model: string;
  prompt: string;
  skill: {
    name: string;
    description: string;
    path: string;
  };
}

export interface HostedRunRequest {
  model: string;
  prompt: string;
  skill: {
    skill_id: string;
    version?: number | "latest";
  };
}

export interface RunResult {
  mode: "local" | "hosted";
  outputText: string;
  responseId?: string;
  raw?: unknown;
  mock?: boolean;
}

interface ResponsesClient {
  responses: {
    create(input: unknown): Promise<unknown>;
  };
}

export interface SkillsProvider {
  listSkills(): Promise<HostedSkill[]>;
  uploadSkillZip(input: UploadSkillZipInput): Promise<HostedSkill>;
  createSkillVersion(input: CreateSkillVersionInput): Promise<HostedSkillVersion>;
  runWithLocalSkill(request: LocalRunRequest): Promise<RunResult>;
  runWithHostedSkill(request: HostedRunRequest): Promise<RunResult>;
}

export interface SkillsProviderOptions {
  rootDir?: string;
  dataDir?: string;
  apiKey?: string;
  mockMode?: boolean;
  client?: ResponsesClient;
}

interface MockStore {
  skills: HostedSkill[];
}

export class MockSkillsProvider implements SkillsProvider {
  private readonly rootDir?: string;
  private readonly dataDir: string;

  constructor(options: SkillsProviderOptions = {}) {
    this.rootDir = options.rootDir;
    this.dataDir = options.dataDir ?? join(resolveProjectRoot(options.rootDir), ".data");
  }

  async listSkills(): Promise<HostedSkill[]> {
    return (await this.readStore()).skills;
  }

  async uploadSkillZip(input: UploadSkillZipInput): Promise<HostedSkill> {
    const store = await this.readStore();
    const now = Math.floor(Date.now() / 1000);
    const existing = store.skills.find((skill) => skill.id === mockSkillId(input.skillName));
    const skill =
      existing ??
      ({
        id: mockSkillId(input.skillName),
        object: "skill",
        name: input.skillName,
        description: `Mock upload from ${basename(input.zipPath)}`,
        created_at: now,
        default_version: 1,
        latest_version: 1,
        mock: true
      } satisfies HostedSkill);

    if (!existing) {
      store.skills.push(skill);
    }
    await this.writeStore(store);
    return skill;
  }

  async createSkillVersion(input: CreateSkillVersionInput): Promise<HostedSkillVersion> {
    const store = await this.readStore();
    const skill = store.skills.find((entry) => entry.id === input.skillId);
    if (!skill) {
      throw new Error(`Hosted skill not found: ${input.skillId}`);
    }

    const nextVersion = Number(skill.latest_version) + 1;
    skill.latest_version = nextVersion;
    if (input.makeDefault) {
      skill.default_version = nextVersion;
    }
    await this.writeStore(store);

    return {
      skill_id: input.skillId,
      version: nextVersion,
      object: "skill.version",
      created_at: Math.floor(Date.now() / 1000),
      mock: true
    };
  }

  async runWithLocalSkill(request: LocalRunRequest): Promise<RunResult> {
    return {
      mode: "local",
      outputText: `[mock:local] ${request.skill.name} handled prompt: ${request.prompt}`,
      responseId: `resp_mock_${request.skill.name}`,
      mock: true
    };
  }

  async runWithHostedSkill(request: HostedRunRequest): Promise<RunResult> {
    const versionLabel = request.skill.version ?? "default";
    return {
      mode: "hosted",
      outputText: `[mock:hosted] ${request.skill.skill_id}@${versionLabel} handled prompt: ${request.prompt}`,
      responseId: `resp_mock_${request.skill.skill_id}`,
      mock: true
    };
  }

  private async readStore(): Promise<MockStore> {
    try {
      return JSON.parse(await readFile(this.storeFile(), "utf8")) as MockStore;
    } catch (error) {
      if (error instanceof Error && "code" in error && (error as { code?: unknown }).code === "ENOENT") {
        return { skills: [] };
      }
      throw error;
    }
  }

  private async writeStore(store: MockStore): Promise<void> {
    await mkdir(join(this.storeFile(), ".."), { recursive: true });
    await writeFile(this.storeFile(), JSON.stringify(store, null, 2), "utf8");
  }

  private storeFile(): string {
    return join(this.dataDir, "hosted-skills.json");
  }
}

export class OpenAISkillsProvider implements SkillsProvider {
  private readonly apiKey: string;
  private readonly client: ResponsesClient;

  constructor(options: SkillsProviderOptions) {
    if (!options.apiKey) {
      throw new Error("OPENAI_API_KEY is required for real OpenAI mode");
    }
    this.apiKey = options.apiKey;
    this.client = options.client ?? new OpenAI({ apiKey: options.apiKey });
  }

  async listSkills(): Promise<HostedSkill[]> {
    const page = await fetch("https://api.openai.com/v1/skills", {
      headers: { Authorization: `Bearer ${this.apiKey}` }
    });
    await assertOpenAIResponse(page);
    const body = (await page.json()) as { data?: HostedSkill[] };
    return body.data ?? [];
  }

  async uploadSkillZip(input: UploadSkillZipInput): Promise<HostedSkill> {
    const body = new FormData();
    body.append("files", new Blob([await readFile(input.zipPath)], { type: "application/zip" }), basename(input.zipPath));
    const response = await fetch("https://api.openai.com/v1/skills", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}` },
      body
    });
    await assertOpenAIResponse(response);
    return (await response.json()) as HostedSkill;
  }

  async createSkillVersion(input: CreateSkillVersionInput): Promise<HostedSkillVersion> {
    const body = new FormData();
    body.append("files", new Blob([await readFile(input.zipPath)], { type: "application/zip" }), basename(input.zipPath));
    if (input.makeDefault !== undefined) {
      body.append("default", String(input.makeDefault));
    }
    const response = await fetch(`https://api.openai.com/v1/skills/${encodeURIComponent(input.skillId)}/versions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}` },
      body
    });
    await assertOpenAIResponse(response);
    return (await response.json()) as HostedSkillVersion;
  }

  async runWithLocalSkill(request: LocalRunRequest): Promise<RunResult> {
    let response = await this.client.responses.create({
      model: request.model,
      instructions:
        "You are using a developer-controlled local shell runtime. Use local skill instructions from SKILL.md, run non-interactive commands when the requested validation depends on them, and summarize the command outputs.",
      tool_choice: "required",
      tools: [
        {
          type: "shell",
          environment: {
            type: "local",
            skills: [request.skill]
          }
        }
      ],
      input: `Use the ${request.skill.name} skill. ${request.prompt}`
    } as never);
    for (let round = 0; round < 5; round += 1) {
      const shellCalls = extractShellCalls(response);
      if (shellCalls.length === 0) {
        break;
      }
      const previousResponseId = (response as { id?: string }).id;
      if (!previousResponseId) {
        throw new Error("OpenAI local shell response did not include an id");
      }
      const outputs = await Promise.all(shellCalls.map((call) => executeShellCall(call, request.skill.path)));
      response = await this.client.responses.create({
        model: request.model,
        previous_response_id: previousResponseId,
        tools: [
          {
            type: "shell",
            environment: {
              type: "local",
              skills: [request.skill]
            }
          }
        ],
        input: outputs
      } as never);
    }
    return responseToRunResult("local", response);
  }

  async runWithHostedSkill(request: HostedRunRequest): Promise<RunResult> {
    const response = await this.client.responses.create({
      model: request.model,
      tools: [
        {
          type: "shell",
          environment: {
            type: "container_auto",
            skills: [
              {
                type: "skill_reference",
                skill_id: request.skill.skill_id,
                ...(request.skill.version === undefined ? {} : { version: request.skill.version })
              }
            ]
          }
        }
      ],
      input: request.prompt
    } as never);
    return responseToRunResult("hosted", response);
  }
}

export function createSkillsProvider(options: SkillsProviderOptions = {}): SkillsProvider {
  const apiKey = options.apiKey ?? process.env.OPENAI_API_KEY;
  const mockMode = options.mockMode ?? process.env.SKILLS_MOCK_MODE === "1";
  if (mockMode || !apiKey) {
    return new MockSkillsProvider(options);
  }
  return new OpenAISkillsProvider({ ...options, apiKey });
}

function mockSkillId(skillName: string): string {
  return `skill_mock_${skillName}`;
}

interface ShellCall {
  type: "shell_call";
  call_id: string;
  action?: {
    commands?: string[];
    timeout_ms?: number;
    max_output_length?: number;
  };
}

interface ShellCommandResult {
  stdout: string;
  stderr: string;
  outcome:
    | {
        type: "exit";
        exit_code: number | null;
      }
    | {
        type: "timeout";
      };
}

function extractShellCalls(response: unknown): ShellCall[] {
  const output = (response as { output?: unknown }).output;
  if (!Array.isArray(output)) {
    return [];
  }
  return output.filter((item): item is ShellCall => {
    const record = item as Partial<ShellCall>;
    return record.type === "shell_call" && typeof record.call_id === "string";
  });
}

async function executeShellCall(call: ShellCall, cwd: string) {
  const commands = call.action?.commands ?? [];
  const maxOutputLength = call.action?.max_output_length ?? 4096;
  return {
    type: "shell_call_output",
    call_id: call.call_id,
    max_output_length: maxOutputLength,
    output: await Promise.all(commands.map((command) => executeCommand(command, cwd, call.action?.timeout_ms, maxOutputLength)))
  };
}

async function executeCommand(command: string, cwd: string, timeoutMs?: number, maxOutputLength = 4096): Promise<ShellCommandResult> {
  const timeout = Math.min(Math.max(timeoutMs ?? 60_000, 1_000), 120_000);
  try {
    const { stdout, stderr } = await execAsync(command, { cwd, timeout, maxBuffer: 1024 * 1024 });
    return {
      stdout: truncateShellOutput(stdout, maxOutputLength),
      stderr: truncateShellOutput(stderr, maxOutputLength),
      outcome: {
        type: "exit",
        exit_code: 0
      }
    };
  } catch (error) {
    const execError = error as ExecException & { stdout?: string | Buffer; stderr?: string | Buffer };
    const timedOut = Boolean(execError.killed) && execError.signal === "SIGTERM";
    return {
      stdout: truncateShellOutput(execError.stdout ?? "", maxOutputLength),
      stderr: truncateShellOutput(execError.stderr ?? String(error), maxOutputLength),
      outcome: timedOut
        ? { type: "timeout" }
        : {
            type: "exit",
            exit_code: typeof execError.code === "number" ? execError.code : null
          }
    };
  }
}

function truncateShellOutput(output: string | Buffer, maxLength: number): string {
  const text = typeof output === "string" ? output : output.toString("utf8");
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}\n...[truncated]`;
}

async function assertOpenAIResponse(response: Response): Promise<void> {
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`OpenAI request failed (${response.status}): ${detail}`);
  }
}

function responseToRunResult(mode: "local" | "hosted", response: unknown): RunResult {
  const record = response as { id?: string; output_text?: string };
  return {
    mode,
    outputText: record.output_text ?? "",
    responseId: record.id,
    raw: response
  };
}
