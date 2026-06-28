import React from "react";
import { useStore } from "../store";
import type { CategoryKey } from "../../../shared/types";

const TABS: Array<{ key: CategoryKey; label: string }> = [
  { key: "POSTSCLUSTER", label: "Posts" },
  { key: "COMMENTSCLUSTER", label: "Comments" },
  { key: "GROUPPOSTS", label: "Group posts" }
];

export default function CategoryTabs() {
  const category = useStore((s) => s.category);
  const setCategory = useStore((s) => s.setCategory);

  return (
    <div className="flex gap-1 p-1 mb-4 bg-ink-800 border border-ink-600 rounded-xl w-fit">
      {TABS.map((tab) => {
        const active = category === tab.key;
        return (
          <button
            key={tab.key}
            onClick={() => setCategory(tab.key)}
            className={
              "px-4 py-1.5 text-sm rounded-lg transition-colors " +
              (active
                ? "bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-card"
                : "text-slate-300 hover:bg-ink-700")
            }
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
