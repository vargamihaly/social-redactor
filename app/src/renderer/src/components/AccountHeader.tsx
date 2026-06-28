import React from "react";
import { useStore } from "../store";

export default function AccountHeader() {
  const easyAdvanced = useStore((s) => s.easyAdvanced);
  const setEasyAdvanced = useStore((s) => s.setEasyAdvanced);

  return (
    <div className="flex items-center justify-between bg-ink-800 border border-ink-600 rounded-2xl px-4 py-3 mb-4 shadow-card">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-400 to-iris-500" />
        <span className="font-semibold">Mihály Varga</span>
        <span className="text-slate-500 text-sm">⌄</span>
        <span className="text-slate-400 text-sm ml-2">ⓘ Notes &amp; Limitations</span>
      </div>
      <div className="flex bg-ink-700 rounded-xl p-0.5 text-sm">
        {(["easy", "advanced"] as const).map((v) => (
          <button
            key={v}
            onClick={() => setEasyAdvanced(v)}
            className={
              "px-3 py-1 rounded-lg capitalize transition-colors " +
              (easyAdvanced === v ? "bg-brand-500 text-white" : "text-slate-300 hover:text-white")
            }
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}
