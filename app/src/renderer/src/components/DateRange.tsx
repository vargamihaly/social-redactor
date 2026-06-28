import React from "react";
import Card from "./Card";
import {
  endPresetDate,
  startPresetDate,
  useStore,
  type EndPreset,
  type StartPreset
} from "../store";

const START_PRESETS: Array<{ p: StartPreset; label: string }> = [
  { p: "yesterday", label: "Yesterday" },
  { p: "week", label: "Week" },
  { p: "month", label: "Month" },
  { p: "year", label: "Year" },
  { p: "alltime", label: "All time" }
];

const END_PRESETS: Array<{ p: EndPreset; label: string }> = [
  { p: "yesterday", label: "Yesterday" },
  { p: "week", label: "Week" },
  { p: "month", label: "Month" },
  { p: "year", label: "Year" },
  { p: "now", label: "Now" }
];

function PresetButton({
  label,
  active,
  onClick
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={
        "px-3 py-1.5 text-sm rounded-lg border transition-colors " +
        (active
          ? "bg-brand-500 border-brand-500 text-white"
          : "border-ink-500 text-slate-300 hover:bg-ink-700")
      }
    >
      {label}
    </button>
  );
}

export default function DateRange() {
  const dateKind = useStore((s) => s.dateKind);
  const setDateKind = useStore((s) => s.setDateKind);
  const startDate = useStore((s) => s.startDate);
  const endDate = useStore((s) => s.endDate);
  const setStartDate = useStore((s) => s.setStartDate);
  const setEndDate = useStore((s) => s.setEndDate);

  const selected = `${startDate || "earliest"} → ${endDate || "now"}`;

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
          <span className="font-medium">Date Range</span>
        </div>
        <div className="flex bg-ink-700 rounded-xl p-0.5 text-sm">
          {(["absolute", "relative"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setDateKind(k)}
              className={
                "px-3 py-1 rounded-lg capitalize transition-colors " +
                (dateKind === k ? "bg-brand-500 text-white" : "text-slate-300 hover:text-white")
              }
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] gap-3 items-start">
        <div>
          <div className="text-xs text-slate-400 mb-2">Starting point (older)</div>
          <div className="flex flex-wrap gap-2 mb-2">
            {START_PRESETS.map((b) => (
              <PresetButton
                key={b.p}
                label={b.label}
                active={startDate === startPresetDate(b.p)}
                onClick={() => setStartDate(startPresetDate(b.p))}
              />
            ))}
          </div>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full bg-ink-900 border border-ink-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
          <button onClick={() => setStartDate("")} className="text-xs text-accent-red mt-1">
            Reset
          </button>
        </div>

        <div className="pt-12 text-brand-400">→</div>

        <div>
          <div className="text-xs text-slate-400 mb-2">Endpoint (newer)</div>
          <div className="flex flex-wrap gap-2 mb-2">
            {END_PRESETS.map((b) => (
              <PresetButton
                key={b.p}
                label={b.label}
                active={endDate === (b.p === "now" ? "" : endPresetDate(b.p))}
                onClick={() => setEndDate(b.p === "now" ? "" : endPresetDate(b.p))}
              />
            ))}
          </div>
          <input
            type="date"
            value={endDate}
            placeholder="now"
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full bg-ink-900 border border-ink-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
          <button onClick={() => setEndDate("")} className="text-xs text-accent-red mt-1">
            Reset
          </button>
        </div>
      </div>

      <p className="text-sm text-slate-400 mt-3">
        Selected range: <span className="text-white">{selected}</span>
      </p>
    </Card>
  );
}
