import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MockSkillsProvider, OpenAISkillsProvider, createSkillsProvider } from "../src/index.js";

const roots: string[] = [];

async function createZipFixture(): Promise<{ rootDir: string; zipPath: string }> {
  const rootDir = await mkdtemp(join(tmpdir(), "skill-provider-"));
  roots.push(rootDir);
  const packageDir = join(rootDir, ".data", "packages");
  await mkdir(packageDir, { recursive: true });
  const zipPath = join(packageDir, "basic-math-20260610.zip");
  await writeFile(zipPath, "fake zip bytes", "utf8");
  return { rootDir, zipPath };
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("MockSkillsProvider", () => {
  it("persists mock uploaded skills and creates incrementing versions", async () => {
    const { rootDir, zipPath } = await createZipFixture();
    const provider = new MockSkillsProvider({ rootDir });

    const uploaded = await provider.uploadSkillZip({ zipPath, skillName: "basic-math" });
    const version = await provider.createSkillVersion({
      skillId: uploaded.id,
      zipPath,
      makeDefault: true
    });
    const listed = await new MockSkillsProvider({ rootDir }).listSkills();

    expect(uploaded).toMatchObject({
      id: "skill_mock_basic-math",
      name: "basic-math",
      default_version: 1,
      latest_version: 1,
      mock: true
    });
    expect(version).toMatchObject({ skill_id: uploaded.id, version: 2, mock: true });
    expect(listed[0]).toMatchObject({ id: uploaded.id, default_version: 2, latest_version: 2 });
  });

  it("returns deterministic mock local and hosted run output", async () => {
    const { rootDir } = await createZipFixture();
    const provider = new MockSkillsProvider({ rootDir });

    await expect(
      provider.runWithLocalSkill({
        model: "gpt-5.5",
        prompt: "Use basic math",
        skill: {
          name: "basic-math",
          description: "Math",
          path: "/tmp/basic-math"
        }
      })
    ).resolves.toMatchObject({
      mode: "local",
      outputText: "[mock:local] basic-math handled prompt: Use basic math"
    });

    await expect(
      provider.runWithHostedSkill({
        model: "gpt-5.5",
        prompt: "Use hosted basic math",
        skill: {
          skill_id: "skill_mock_basic-math",
          version: 2
        }
      })
    ).resolves.toMatchObject({
      mode: "hosted",
      outputText: "[mock:hosted] skill_mock_basic-math@2 handled prompt: Use hosted basic math"
    });
  });
});

describe("createSkillsProvider", () => {
  it("uses the mock provider when mock mode is forced", () => {
    const provider = createSkillsProvider({ rootDir: "/tmp/skills-poc", mockMode: true, apiKey: "real-key" });

    expect(provider).toBeInstanceOf(MockSkillsProvider);
  });

  it("uses the mock provider when no API key is configured", () => {
    const provider = createSkillsProvider({ rootDir: "/tmp/skills-poc", mockMode: false });

    expect(provider).toBeInstanceOf(MockSkillsProvider);
  });
});

describe("OpenAISkillsProvider", () => {
  it("executes local shell calls and sends shell_call_output back to Responses", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "skill-provider-local-"));
    roots.push(rootDir);
    const skillDir = join(rootDir, "basic-math");
    await mkdir(join(skillDir, "scripts"), { recursive: true });
    await writeFile(
      join(skillDir, "scripts", "calculate.mjs"),
      "const [, , operation, left, right] = process.argv;\nconsole.log(JSON.stringify({ operation, inputs: [Number(left), Number(right)], result: Number(left) + Number(right) }));\n",
      "utf8"
    );

    const calls: unknown[] = [];
    const client = {
      responses: {
        create: async (input: unknown) => {
          calls.push(input);
          if (calls.length === 1) {
            return {
              id: "resp_1",
              output_text: "",
              output: [
                {
                  type: "shell_call",
                  call_id: "call_1",
                  action: {
                    commands: ["node scripts/calculate.mjs add 144 377"],
                    timeout_ms: 5000,
                    max_output_length: 4096
                  },
                  status: "in_progress"
                }
              ]
            };
          }
          return {
            id: "resp_2",
            output_text: "The local helper returned 521.",
            output: []
          };
        }
      }
    };
    const provider = new OpenAISkillsProvider({ apiKey: "test-key", client });

    const result = await provider.runWithLocalSkill({
      model: "gpt-5.5",
      prompt: "Use basic math",
      skill: {
        name: "basic-math",
        description: "Math",
        path: skillDir
      }
    });

    expect(result).toMatchObject({
      mode: "local",
      outputText: "The local helper returned 521.",
      responseId: "resp_2"
    });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({
      tool_choice: "required",
      input: "Use the basic-math skill. Use basic math"
    });
    expect(calls[1]).toMatchObject({
      previous_response_id: "resp_1",
      input: [
        {
          type: "shell_call_output",
          call_id: "call_1",
          max_output_length: 4096,
          output: [
            {
              stdout: '{"operation":"add","inputs":[144,377],"result":521}\n',
              stderr: "",
              outcome: {
                type: "exit",
                exit_code: 0
              }
            }
          ]
        }
      ]
    });
  });
});
