import React from "react";

function Item({
  label,
  active,
  badge,
  muted
}: {
  label: string;
  active?: boolean;
  badge?: string;
  muted?: boolean;
}) {
  return (
    <div
      className={
        "relative flex items-center justify-between pl-4 pr-3 py-2 rounded-lg text-sm cursor-default transition-colors " +
        (active
          ? "bg-brand-500/10 text-white"
          : muted
            ? "text-slate-500 hover:text-slate-300"
            : "text-slate-300 hover:bg-ink-700")
      }
    >
      {active && (
        <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-brand-500" />
      )}
      <span>{label}</span>
      {badge && (
        <span className="text-[10px] uppercase tracking-wide bg-ink-600 text-slate-300 rounded px-1.5 py-0.5">
          {badge}
        </span>
      )}
    </div>
  );
}

function Section({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-4 pt-5 pb-1 text-[10px] uppercase tracking-[0.18em] text-slate-500">
      {children}
    </div>
  );
}

export default function Sidebar() {
  return (
    <aside className="h-full w-[240px] shrink-0 bg-ink-850 border-r border-ink-600 flex flex-col">
      <div className="px-4 py-4 flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-400 to-iris-500 grid place-items-center text-ink-900 font-black">
          V
        </div>
        <div className="leading-tight">
          <div className="font-semibold tracking-tight">Vanish</div>
          <div className="text-[10px] text-slate-500">content cleaner</div>
        </div>
      </div>

      <nav className="px-2 flex-1 overflow-y-auto">
        <Item label="Home" />
        <Section>Social Media</Section>
        <Item label="Overview" />
        <div className="px-4 pt-2 pb-1 text-xs text-slate-400">Accounts</div>
        <Item label="Facebook · Mihály Varga" active />
        <div className="px-3 py-2">
          <button className="w-full border border-ink-500 text-slate-300 text-sm rounded-lg py-1.5 hover:bg-ink-700 hover:border-ink-500/0 hover:ring-1 hover:ring-brand-500/40 transition">
            + Add account
          </button>
        </div>
        <Item label="Schedule" muted />
        <Item label="Disappearing Mode" muted />
        <Item label="Local Archive" badge="OFF" muted />

        <Section>Privacy Tools</Section>
        <Item label="Data Brokers" badge="Beta" muted />
      </nav>

      <div className="px-4 py-3 border-t border-ink-600 text-xs text-slate-500 truncate">
        vmisi20@gmail.com
      </div>
    </aside>
  );
}
