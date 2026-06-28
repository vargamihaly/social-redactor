import React, { useEffect, useRef } from "react";
import { useStore } from "../store";

export default function LogPanel() {
  const logs = useStore((s) => s.logs);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [logs]);

  return (
    <div className="h-40 border-t border-ink-600 bg-ink-900">
      <div className="px-3 py-1.5 text-[10px] uppercase tracking-widest text-gray-500">
        Activity log
      </div>
      <div ref={ref} className="h-[120px] overflow-y-auto px-3 pb-2 font-mono text-[11px] leading-5 text-gray-400">
        {logs.length === 0 && <div className="text-gray-600">—</div>}
        {logs.map((line, i) => (
          <div key={i} className="whitespace-pre-wrap">
            {line}
          </div>
        ))}
      </div>
    </div>
  );
}
