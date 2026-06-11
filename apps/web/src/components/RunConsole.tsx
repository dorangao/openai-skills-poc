"use client";

import { RefreshCw } from "lucide-react";
import type { RunTrace } from "../lib/types";

interface RunConsoleProps {
  traces: RunTrace[];
  onRefresh: () => void;
}

export function RunConsole({ traces, onRefresh }: RunConsoleProps) {
  return (
    <section className="panel run-console" aria-label="Run Console">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Audit</p>
          <h2>Run Console</h2>
        </div>
        <button className="icon-button" type="button" onClick={onRefresh} aria-label="Refresh runs">
          <RefreshCw size={16} />
        </button>
      </div>
      <div className="trace-list">
        {traces.length === 0 ? <p className="empty-state">No runs recorded yet.</p> : null}
        {traces.map((trace) => (
          <article className="trace-row" key={trace.id}>
            <div>
              <span className={`mode ${trace.mode}`}>{trace.mode}</span>
              <strong>{trace.skillName ?? "unknown skill"}</strong>
              <span className="muted">{new Date(trace.createdAt).toLocaleString()}</span>
            </div>
            <pre>{String(trace.response?.outputText ?? trace.error ?? "No output")}</pre>
          </article>
        ))}
      </div>
    </section>
  );
}

