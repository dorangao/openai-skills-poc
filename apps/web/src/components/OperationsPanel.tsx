"use client";

import { Box, CloudUpload, Layers3, PlayCircle } from "lucide-react";
import type { HostedSkill, PackageResult } from "../lib/types";

interface OperationsPanelProps {
  selectedSkill?: string;
  hostedSkills: HostedSkill[];
  providerMode?: "mock" | "openai";
  latestPackage?: PackageResult;
  model: string;
  prompt: string;
  hostedSkillId: string;
  version: string;
  onModelChange: (value: string) => void;
  onPromptChange: (value: string) => void;
  onHostedSkillIdChange: (value: string) => void;
  onVersionChange: (value: string) => void;
  onPackage: () => void;
  onUpload: () => void;
  onCreateVersion: () => void;
  onRunLocal: () => void;
  onRunHosted: () => void;
}

export function OperationsPanel({
  selectedSkill,
  hostedSkills,
  providerMode,
  latestPackage,
  model,
  prompt,
  hostedSkillId,
  version,
  onModelChange,
  onPromptChange,
  onHostedSkillIdChange,
  onVersionChange,
  onPackage,
  onUpload,
  onCreateVersion,
  onRunLocal,
  onRunHosted
}: OperationsPanelProps) {
  const providerLabel = providerMode === "openai" ? "OpenAI Mode" : providerMode === "mock" ? "Mock Mode" : "Checking Mode";

  return (
    <section className="panel operations-panel" aria-label="Operations">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Local and hosted</p>
          <h2>Operations</h2>
        </div>
        <span className="chip">{providerLabel}</span>
      </div>

      <div className="operation-group">
        <h3>Package</h3>
        <button className="primary full-width" type="button" disabled={!selectedSkill} onClick={onPackage}>
          <Box size={16} />
          Package
        </button>
        <p className="muted truncate">{latestPackage?.zipPath ?? "No package generated yet."}</p>
      </div>

      <div className="operation-group">
        <h3>Upload</h3>
        <button className="full-width" type="button" disabled={!latestPackage} onClick={onUpload}>
          <CloudUpload size={16} />
          Upload
        </button>
        <button className="full-width" type="button" disabled={!latestPackage || !hostedSkillId} onClick={onCreateVersion}>
          <Layers3 size={16} />
          Create Version
        </button>
      </div>

      <div className="operation-group">
        <h3>Trigger</h3>
        <label>
          Model
          <input value={model} onChange={(event) => onModelChange(event.target.value)} />
        </label>
        <label>
          Hosted skill id
          <select value={hostedSkillId} onChange={(event) => onHostedSkillIdChange(event.target.value)}>
            <option value="">Select hosted skill</option>
            {hostedSkills.map((skill) => (
              <option key={skill.id} value={skill.id}>
                {skill.id}
              </option>
            ))}
          </select>
        </label>
        <label>
          Version
          <input value={version} onChange={(event) => onVersionChange(event.target.value)} placeholder="default, latest, or number" />
        </label>
        <label>
          Prompt
          <textarea value={prompt} onChange={(event) => onPromptChange(event.target.value)} rows={5} />
        </label>
        <div className="segmented-actions">
          <button type="button" disabled={!selectedSkill} onClick={onRunLocal}>
            <PlayCircle size={16} />
            Run Local
          </button>
          <button type="button" disabled={!hostedSkillId} onClick={onRunHosted}>
            <PlayCircle size={16} />
            Run Hosted
          </button>
        </div>
      </div>
    </section>
  );
}
