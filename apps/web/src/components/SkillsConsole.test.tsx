// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SkillsConsole } from "./SkillsConsole";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/api/skills")) {
      return jsonResponse({
        skills: [
          {
            name: "basic-math",
            description: "Perform deterministic arithmetic checks.",
            valid: true
          }
        ]
      });
    }
    if (url.endsWith("/api/healthz")) {
      return jsonResponse({ ok: true, provider: "openai" });
    }
    if (url.endsWith("/api/skills/basic-math/editor")) {
      return jsonResponse({
        skillName: "basic-math",
        files: [
          {
            path: "SKILL.md",
            content: "---\nname: basic-math\ndescription: Math.\n---\n\n# Basic Math"
          },
          { path: "scripts/calculate.mjs", content: "console.log(1);\n" }
        ]
      });
    }
    if (url.endsWith("/api/runs")) {
      return jsonResponse({
        traces: [
          {
            id: "trace_1",
            createdAt: "2026-06-10T16:00:00.000Z",
            mode: "local",
            skillName: "basic-math",
            request: { prompt: "Use basic math" },
            response: { outputText: "[mock:local] basic-math handled prompt: Use basic math" }
          }
        ]
      });
    }
    if (url.endsWith("/api/openai/skills")) {
      return jsonResponse({ skills: [] });
    }
    return jsonResponse({});
  });
});

describe("SkillsConsole", () => {
  it("renders skill library, editor, operations, and run console", async () => {
    render(<SkillsConsole />);

    expect(await screen.findByRole("heading", { name: "Agent Skills Console" })).toBeInTheDocument();
    expect((await screen.findAllByText("basic-math")).length).toBeGreaterThan(0);
    expect(await screen.findByText("SKILL.md")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Package" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Upload" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run Local" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run Hosted" })).toBeInTheDocument();
    expect(await screen.findByText("OpenAI Mode")).toBeInTheDocument();
    expect(screen.queryByText("Mock Mode")).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("[mock:local] basic-math handled prompt: Use basic math")).toBeInTheDocument();
    });
  });
});

function jsonResponse(body: unknown): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    })
  );
}
