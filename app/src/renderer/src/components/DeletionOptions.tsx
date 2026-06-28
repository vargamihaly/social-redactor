import React, { useState } from "react";
import Card from "./Card";
import { useStore } from "../store";
import type { ExtendedMode } from "../../../shared/types";

const EXTENDED: Array<{ v: ExtendedMode; label: string }> = [
  { v: "off", label: "Off" },
  { v: "yearly", label: "Yearly" },
  { v: "monthly", label: "Monthly" }
];

export default function DeletionOptions() {
  const extended = useStore((s) => s.extended);
  const setExtended = useStore((s) => s.setExtended);
  const keywords = useStore((s) => s.keywords);
  const addKeyword = useStore((s) => s.addKeyword);
  const removeKeyword = useStore((s) => s.removeKeyword);
  const max = useStore((s) => s.max);
  const setMax = useStore((s) => s.setMax);
  const [draft, setDraft] = useState("");

  const submit = () => {
    const k = draft.trim();
    if (k) addKeyword(k);
    setDraft("");
  };

  return (
    <Card title="Deletion Options">
      <div className="mb-4">
        <div className="text-sm font-medium mb-1">Extended Mode</div>
        <p className="text-xs text-slate-500 mb-2">
          Some large or old accounts have issues with Facebook not loading all content. If content
          is missing from your results, try this.
        </p>
        <div className="inline-flex gap-1 bg-ink-700 rounded-xl p-0.5 text-sm">
          {EXTENDED.map((e) => (
            <button
              key={e.v}
              onClick={() => setExtended(e.v)}
              className={
                "px-3 py-1 rounded-lg transition-colors " +
                (extended === e.v ? "bg-brand-500 text-white" : "text-slate-300 hover:text-white")
              }
            >
              {e.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-4">
        <div className="text-sm font-medium mb-1">Keywords to delete</div>
        <p className="text-xs text-slate-500 mb-2">
          Only delete content containing these words or phrases.
        </p>
        <div className="flex gap-2">
          <input
            value={draft}
            placeholder="e.g. monkeys"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            className="flex-1 bg-ink-900 border border-ink-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
          <button
            onClick={submit}
            className="bg-brand-500 hover:bg-brand-600 text-white px-4 rounded-lg text-sm transition-colors"
          >
            Add
          </button>
        </div>
        {keywords.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {keywords.map((k) => (
              <span
                key={k}
                onClick={() => removeKeyword(k)}
                className="bg-ink-600 text-slate-200 rounded-full px-3 py-1 text-xs cursor-pointer hover:bg-ink-500 transition-colors"
              >
                {k} ✕
              </span>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="text-sm font-medium mb-1">Max deletions (safety cap)</div>
        <p className="text-xs text-slate-500 mb-2">0 = unlimited. Use a small number for a pilot.</p>
        <input
          type="number"
          min={0}
          value={max}
          onChange={(e) => setMax(parseInt(e.target.value, 10))}
          className="w-32 bg-ink-900 border border-ink-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
      </div>
    </Card>
  );
}
