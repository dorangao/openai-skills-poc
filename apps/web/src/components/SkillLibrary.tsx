"use client";

import { CheckCircle2, CircleAlert, RefreshCw } from "lucide-react";
import type { LocalSkillSummary } from "../lib/types";

interface SkillLibraryProps {
  skills: LocalSkillSummary[];
  selectedSkill?: string;
  isLoading: boolean;
  onRefresh: () => void;
  onSelect: (skillName: string) => void;
}

export function SkillLibrary({ skills, selectedSkill, isLoading, onRefresh, onSelect }: SkillLibraryProps) {
  return (
    <section className="panel skill-library" aria-label="Skills">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Local</p>
          <h2>Skills</h2>
        </div>
        <button className="icon-button" type="button" onClick={onRefresh} aria-label="Refresh skills">
          <RefreshCw size={16} />
        </button>
      </div>
      <div className="skill-list">
        {isLoading ? <p className="muted">Loading skills...</p> : null}
        {skills.map((skill) => (
          <button
            className={`skill-row ${selectedSkill === skill.name ? "selected" : ""}`}
            key={skill.name}
            type="button"
            onClick={() => onSelect(skill.name)}
          >
            <span className="skill-row-main">
              <span className="skill-row-title">{skill.name}</span>
              <span className="skill-row-description">{skill.description}</span>
            </span>
            <span className={`status-dot ${skill.valid ? "valid" : "invalid"}`} title={skill.valid ? "Valid" : skill.error}>
              {skill.valid ? <CheckCircle2 size={16} /> : <CircleAlert size={16} />}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

