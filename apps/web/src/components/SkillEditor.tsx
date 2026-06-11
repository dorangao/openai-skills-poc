"use client";

import { RotateCcw, Save } from "lucide-react";
import { useMemo, useState } from "react";
import type { EditableSkillFile, SkillEditorPayload } from "../lib/types";

interface SkillEditorProps {
  editor?: SkillEditorPayload;
  isLoading: boolean;
  onSave: (file: EditableSkillFile) => void;
  onRestore: (path: string) => void;
}

export function SkillEditor({ editor, isLoading, onSave, onRestore }: SkillEditorProps) {
  const [activePath, setActivePath] = useState("SKILL.md");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const activeFile = useMemo(() => {
    const file = editor?.files.find((candidate) => candidate.path === activePath) ?? editor?.files[0];
    return file;
  }, [activePath, editor?.files]);
  const content = activeFile ? drafts[activeFile.path] ?? activeFile.content : "";

  if (isLoading) {
    return (
      <section className="panel editor-panel" aria-label="Editor">
        <div className="panel-header">
          <h2>Editor</h2>
        </div>
        <p className="empty-state">Loading editor...</p>
      </section>
    );
  }

  return (
    <section className="panel editor-panel" aria-label="Editor">
      <div className="panel-header editor-header">
        <div>
          <p className="eyebrow">Bundle</p>
          <h2>Editor</h2>
        </div>
        {activeFile ? (
          <div className="editor-actions">
            <button type="button" onClick={() => onRestore(activeFile.path)}>
              <RotateCcw size={15} />
              Restore
            </button>
            <button className="primary" type="button" onClick={() => onSave({ path: activeFile.path, content })}>
              <Save size={15} />
              Save
            </button>
          </div>
        ) : null}
      </div>
      <div className="tabs" role="tablist" aria-label="Skill files">
        {editor?.files.map((file) => (
          <button
            className={`tab ${activeFile?.path === file.path ? "active" : ""}`}
            key={file.path}
            type="button"
            onClick={() => setActivePath(file.path)}
          >
            {file.path}
          </button>
        ))}
      </div>
      {activeFile ? (
        <textarea
          className="code-editor"
          value={content}
          onChange={(event) => setDrafts((current) => ({ ...current, [activeFile.path]: event.target.value }))}
          spellCheck={false}
        />
      ) : (
        <p className="empty-state">Select a skill to edit its files.</p>
      )}
    </section>
  );
}

