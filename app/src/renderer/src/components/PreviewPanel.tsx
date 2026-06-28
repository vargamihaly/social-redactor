import React from "react";
import { useStore, type RowStatus } from "../store";
import LogPanel from "./LogPanel";

const STATUS_COLOR: Record<RowStatus, string> = {
  preview: "#34d399",
  older: "#64748b",
  newer: "#38bdf8",
  review: "#fbbf24",
  deleted: "#14b8a6",
  failed: "#fb7185"
};

const STATUS_LABEL: Record<RowStatus, string> = {
  preview: "candidate",
  older: "older (skip)",
  newer: "newer (skip)",
  review: "review",
  deleted: "deleted",
  failed: "failed"
};

export default function PreviewPanel() {
  const rows = useStore((s) => s.rows);
  const totals = useStore((s) => s.totals);
  const running = useStore((s) => s.running);
  const pendingReview = useStore((s) => s.pendingReview);
  const decide = useStore((s) => s.decide);

  const matched = rows.filter((r) => r.status === "preview" || r.status === "review").length;

  return (
    <div className="h-full w-[380px] shrink-0 bg-ink-850 border-l border-ink-600 flex flex-col">
      <div className="px-4 py-3 border-b border-ink-600 flex items-center justify-between">
        <span className="font-medium">Results</span>
        <span className="text-xs text-slate-400 flex items-center gap-1.5">
          seen {totals.seen} · deleted {totals.deleted}
          {running && (
            <span className="inline-flex items-center gap-1 text-brand-400">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse" />
              running
            </span>
          )}
        </span>
      </div>

      {pendingReview && (
        <div className="m-3 p-3 rounded-xl border border-accent-amber/40 bg-accent-amber/10">
          <div className="text-xs text-slate-300 mb-1">{pendingReview.dateText}</div>
          <div className="text-sm mb-2 line-clamp-3">{pendingReview.preview}</div>
          <div className="flex gap-2">
            <button
              onClick={() => decide(false)}
              className="flex-1 bg-accent-red text-white rounded-lg py-1.5 text-sm font-medium"
            >
              Delete
            </button>
            <button
              onClick={() => decide(true)}
              className="flex-1 border border-ink-500 text-slate-200 rounded-lg py-1.5 text-sm hover:bg-ink-700"
            >
              Keep
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-3 py-2">
        <div className="text-xs text-slate-500 mb-2">{matched} matched in range</div>
        {rows.length === 0 && (
          <div className="text-sm text-slate-600 mt-8 text-center">
            No results yet. Pick a category, range and mode, then Start.
          </div>
        )}
        {rows.map((r) => (
          <div key={r.candidate.key} className="py-2 border-b border-ink-700/60 flex gap-2">
            <span
              className="mt-1.5 w-2 h-2 rounded-full shrink-0"
              style={{ background: STATUS_COLOR[r.status] }}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-300">{r.candidate.dateText}</span>
                <span className="text-[10px] uppercase tracking-wide text-slate-500">
                  {STATUS_LABEL[r.status]}
                </span>
              </div>
              <div className="text-xs text-slate-500 truncate">{r.candidate.preview}</div>
            </div>
          </div>
        ))}
      </div>

      <LogPanel />
    </div>
  );
}
