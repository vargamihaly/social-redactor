import React from "react";
import { useStore } from "../store";
import type { Mode } from "../../../shared/types";

const CARDS: Array<{ m: Mode; icon: string; title: string; desc: string; disabled?: boolean }> = [
  { m: "preview", icon: "👁", title: "Preview", desc: "See what will be deleted." },
  { m: "delete", icon: "🗑", title: "Delete", desc: "Deletes without previewing." },
  { m: "review", icon: "🔍", title: "Review & Delete", desc: "Confirm each item." },
  {
    m: "schedule",
    icon: "🕒",
    title: "Schedule",
    desc: "Recurring (phase 2).",
    disabled: true
  }
];

export default function ModeCards() {
  const mode = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);

  return (
    <div className="grid grid-cols-4 gap-3 mb-4">
      {CARDS.map((c) => {
        const active = mode === c.m;
        return (
          <button
            key={c.m}
            disabled={c.disabled}
            onClick={() => !c.disabled && setMode(c.m)}
            className={
              "text-left rounded-2xl border p-3 transition-all " +
              (active
                ? "border-brand-500 bg-gradient-to-br from-brand-500/15 to-iris-500/10 ring-1 ring-brand-500/40"
                : c.disabled
                  ? "border-ink-600 bg-ink-800 opacity-50 cursor-not-allowed"
                  : "border-ink-600 bg-ink-800 hover:border-ink-500 hover:bg-ink-700")
            }
          >
            <div className="flex items-center gap-2 mb-1">
              <span
                className={
                  "w-7 h-7 grid place-items-center rounded-lg " +
                  (active ? "bg-brand-500/20" : "bg-ink-700")
                }
              >
                {c.icon}
              </span>
              <span className="text-sm font-medium">{c.title}</span>
            </div>
            <div className="text-xs text-slate-500">{c.desc}</div>
          </button>
        );
      })}
    </div>
  );
}
