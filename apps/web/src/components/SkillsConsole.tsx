"use client";

import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { skillsApi } from "../lib/api";
import type { EditableSkillFile, PackageResult } from "../lib/types";
import { OperationsPanel } from "./OperationsPanel";
import { RunConsole } from "./RunConsole";
import { SkillEditor } from "./SkillEditor";
import { SkillLibrary } from "./SkillLibrary";

export function SkillsConsole() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <SkillsConsoleInner />
    </QueryClientProvider>
  );
}

function SkillsConsoleInner() {
  const queryClient = useQueryClient();
  const [selectedSkill, setSelectedSkill] = useState<string>();
  const [latestPackage, setLatestPackage] = useState<PackageResult>();
  const [model, setModel] = useState("gpt-5.5");
  const [prompt, setPrompt] = useState("Use the selected skill to complete a short smoke test.");
  const [hostedSkillId, setHostedSkillId] = useState("");
  const [version, setVersion] = useState("latest");
  const [message, setMessage] = useState<string>();

  const skillsQuery = useQuery({ queryKey: ["skills"], queryFn: skillsApi.listSkills });
  const healthQuery = useQuery({ queryKey: ["health"], queryFn: skillsApi.health });
  const hostedQuery = useQuery({ queryKey: ["hosted-skills"], queryFn: skillsApi.listHostedSkills });
  const runsQuery = useQuery({ queryKey: ["runs"], queryFn: skillsApi.listRuns });
  const editorQuery = useQuery({
    queryKey: ["skill-editor", selectedSkill],
    queryFn: () => skillsApi.getEditor(selectedSkill ?? ""),
    enabled: Boolean(selectedSkill)
  });

  const skills = skillsQuery.data?.skills ?? [];
  const hostedSkills = hostedQuery.data?.skills ?? [];

  useEffect(() => {
    if (!selectedSkill && skills[0]) {
      setSelectedSkill(skills[0].name);
    }
  }, [selectedSkill, skills]);

  useEffect(() => {
    if (!hostedSkillId && hostedSkills[0]) {
      setHostedSkillId(hostedSkills[0].id);
    }
  }, [hostedSkillId, hostedSkills]);

  const selectedSkillSummary = useMemo(
    () => skills.find((skill) => skill.name === selectedSkill),
    [selectedSkill, skills]
  );

  const saveMutation = useMutation({
    mutationFn: (file: EditableSkillFile) => skillsApi.saveFile(selectedSkill ?? "", file),
    onSuccess: () => {
      setMessage("File saved.");
      queryClient.invalidateQueries({ queryKey: ["skill-editor", selectedSkill] });
      queryClient.invalidateQueries({ queryKey: ["skills"] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Save failed")
  });

  const restoreMutation = useMutation({
    mutationFn: (path: string) => skillsApi.restoreFile(selectedSkill ?? "", path),
    onSuccess: () => {
      setMessage("Latest backup restored.");
      queryClient.invalidateQueries({ queryKey: ["skill-editor", selectedSkill] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Restore failed")
  });

  const packageMutation = useMutation({
    mutationFn: () => skillsApi.packageSkill(selectedSkill ?? ""),
    onSuccess: (result) => {
      setLatestPackage(result.package);
      setMessage("Package created.");
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Package failed")
  });

  const uploadMutation = useMutation({
    mutationFn: () => skillsApi.uploadSkill({ skillName: selectedSkill ?? "", zipPath: latestPackage?.zipPath ?? "" }),
    onSuccess: (result) => {
      setHostedSkillId(result.skill.id);
      setMessage("Skill uploaded.");
      queryClient.invalidateQueries({ queryKey: ["hosted-skills"] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Upload failed")
  });

  const versionMutation = useMutation({
    mutationFn: () => skillsApi.createVersion(hostedSkillId, { zipPath: latestPackage?.zipPath ?? "", makeDefault: true }),
    onSuccess: () => {
      setMessage("Hosted version created.");
      queryClient.invalidateQueries({ queryKey: ["hosted-skills"] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Version creation failed")
  });

  const localRunMutation = useMutation({
    mutationFn: () => skillsApi.runLocal({ model, skillName: selectedSkill ?? "", prompt }),
    onSuccess: () => {
      setMessage("Local run completed.");
      queryClient.invalidateQueries({ queryKey: ["runs"] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Local run failed")
  });

  const hostedRunMutation = useMutation({
    mutationFn: () =>
      skillsApi.runHosted({
        model,
        skillId: hostedSkillId,
        version: parseVersion(version),
        prompt
      }),
    onSuccess: () => {
      setMessage("Hosted run completed.");
      queryClient.invalidateQueries({ queryKey: ["runs"] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Hosted run failed")
  });

  return (
    <main className="console-shell">
      <header className="topbar">
        <div>
          <h1>Agent Skills Console</h1>
          <p>Build, package, upload, and trigger OpenAI Agent Skills from a narrow API boundary.</p>
        </div>
        <div className="topbar-status">
          <span className="chip">{selectedSkillSummary?.valid ? "Valid bundle" : "No bundle selected"}</span>
          <span className="chip">{hostedSkills.length} hosted</span>
        </div>
      </header>

      {message ? <div className="message-bar">{message}</div> : null}

      <div className="console-grid">
        <SkillLibrary
          skills={skills}
          selectedSkill={selectedSkill}
          isLoading={skillsQuery.isLoading}
          onRefresh={() => queryClient.invalidateQueries({ queryKey: ["skills"] })}
          onSelect={setSelectedSkill}
        />
        <SkillEditor
          editor={editorQuery.data}
          isLoading={editorQuery.isLoading}
          onSave={(file) => saveMutation.mutate(file)}
          onRestore={(path) => restoreMutation.mutate(path)}
        />
        <OperationsPanel
          selectedSkill={selectedSkill}
          hostedSkills={hostedSkills}
          providerMode={healthQuery.data?.provider}
          latestPackage={latestPackage}
          model={model}
          prompt={prompt}
          hostedSkillId={hostedSkillId}
          version={version}
          onModelChange={setModel}
          onPromptChange={setPrompt}
          onHostedSkillIdChange={setHostedSkillId}
          onVersionChange={setVersion}
          onPackage={() => packageMutation.mutate()}
          onUpload={() => uploadMutation.mutate()}
          onCreateVersion={() => versionMutation.mutate()}
          onRunLocal={() => localRunMutation.mutate()}
          onRunHosted={() => hostedRunMutation.mutate()}
        />
        <RunConsole traces={runsQuery.data?.traces ?? []} onRefresh={() => queryClient.invalidateQueries({ queryKey: ["runs"] })} />
      </div>
    </main>
  );
}

function parseVersion(value: string): number | "latest" | undefined {
  if (value.trim() === "" || value.trim() === "default") {
    return undefined;
  }
  if (value.trim() === "latest") {
    return "latest";
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : undefined;
}
