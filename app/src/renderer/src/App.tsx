import React, { useEffect } from "react";
import { useStore } from "./store";
import Sidebar from "./components/Sidebar";
import AccountHeader from "./components/AccountHeader";
import CategoryTabs from "./components/CategoryTabs";
import DateRange from "./components/DateRange";
import DeletionOptions from "./components/DeletionOptions";
import ModeCards from "./components/ModeCards";
import PreviewPanel from "./components/PreviewPanel";

const START_LABEL: Record<string, string> = {
  preview: "Start Preview",
  delete: "Start Deleting",
  review: "Start Review",
  schedule: "Schedule"
};

function ConnectCard() {
  const connect = useStore((s) => s.connect);
  return (
    <div className="max-w-md mx-auto mt-16 bg-ink-800 border border-ink-600 rounded-2xl p-6 text-center shadow-card">
      <div className="flex items-center justify-center gap-3 mb-4">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-brand-400 to-iris-500 text-ink-900 font-black grid place-items-center text-lg">
          V
        </div>
        <span className="text-slate-600 tracking-widest">···</span>
        <div className="w-11 h-11 rounded-xl bg-blue-600 text-white font-bold grid place-items-center text-lg">
          f
        </div>
      </div>
      <h2 className="text-xl font-semibold mb-1">Connect Facebook</h2>
      <p className="text-slate-400 text-sm mb-4">Start cleaning your content in seconds.</p>
      <div className="text-left text-sm text-slate-400 border border-ink-600 rounded-xl p-3 mb-5 space-y-2 bg-ink-900/40">
        <p>
          <span className="text-slate-200 font-medium">Your password is safe:</span> credentials go
          straight to Facebook in the embedded window. This app never sees them.
        </p>
        <p>
          <span className="text-slate-200 font-medium">Private by design:</span> everything runs
          locally. Your content never leaves this computer.
        </p>
      </div>
      <button
        onClick={() => void connect()}
        className="w-full bg-gradient-to-r from-brand-500 to-iris-500 hover:from-brand-600 hover:to-iris-600 text-white font-medium rounded-xl py-2.5 transition-colors"
      >
        Connect Facebook
      </button>
    </div>
  );
}

function ConfigForm() {
  return (
    <>
      <AccountHeader />
      <CategoryTabs />
      <DateRange />
      <DeletionOptions />
      <ModeCards />
    </>
  );
}

export default function App() {
  const ingestEvent = useStore((s) => s.ingestEvent);
  const hasConnected = useStore((s) => s.hasConnected);
  const browserVisible = useStore((s) => s.browserVisible);
  const resultsOpen = useStore((s) => s.resultsOpen);
  const running = useStore((s) => s.running);
  const mode = useStore((s) => s.mode);
  const connect = useStore((s) => s.connect);
  const setBrowserVisible = useStore((s) => s.setBrowserVisible);
  const start = useStore((s) => s.start);
  const stop = useStore((s) => s.stop);
  const clearInputs = useStore((s) => s.clearInputs);

  useEffect(() => {
    const off = window.redact.onEngineEvent(ingestEvent);
    return off;
  }, [ingestEvent]);

  return (
    <div className="h-screen flex flex-col bg-ink-900 text-slate-200">
      {/* Top bar (full width) */}
      <header className="h-[56px] shrink-0 flex items-center justify-between px-4 border-b border-ink-600 bg-gradient-to-b from-ink-850 to-ink-900">
        <div className="text-sm text-slate-400 flex items-center gap-2">
          <span className="text-slate-500">Overview</span>
          <span className="text-slate-600">/</span>
          <span className="inline-flex items-center gap-1.5 text-white font-medium">
            <span className="w-4 h-4 rounded bg-blue-600 grid place-items-center text-[10px] text-white">
              f
            </span>
            Facebook
          </span>
        </div>
        <div className="flex items-center gap-2">
          {hasConnected && (
            <button
              onClick={() => setBrowserVisible(!browserVisible)}
              className="text-sm border border-ink-500 text-slate-300 rounded-lg px-3 py-1.5 hover:bg-ink-700 transition-colors"
            >
              {browserVisible ? "Hide Facebook" : "Show Facebook"}
            </button>
          )}
          {!hasConnected && (
            <button
              onClick={() => void connect()}
              className="text-sm bg-gradient-to-r from-brand-500 to-iris-500 hover:from-brand-600 hover:to-iris-600 text-white rounded-lg px-3 py-1.5 transition-colors"
            >
              Connect Facebook
            </button>
          )}
          {running ? (
            <button
              onClick={() => void stop()}
              className="text-sm bg-accent-red text-white rounded-lg px-4 py-1.5 font-medium"
            >
              Stop
            </button>
          ) : (
            <button
              onClick={() => void start()}
              disabled={!hasConnected}
              className={
                "text-sm rounded-lg px-4 py-1.5 text-white font-medium transition-colors " +
                (hasConnected
                  ? "bg-gradient-to-r from-brand-500 to-brand-600 hover:from-brand-600 hover:to-brand-600"
                  : "bg-ink-600 cursor-not-allowed")
              }
            >
              {START_LABEL[mode]}
            </button>
          )}
        </div>
      </header>

      {/* Body row */}
      <div className="flex-1 flex min-h-0">
        <Sidebar />

        {/* Main region: BrowserView floats over this when browserVisible */}
        <main className="flex-1 min-w-0 overflow-y-auto relative">
          {!browserVisible && (
            <div className="p-6 max-w-3xl mx-auto">
              {hasConnected ? <ConfigForm /> : <ConnectCard />}
              {hasConnected && (
                <div className="flex items-center justify-between mt-2">
                  <button
                    onClick={clearInputs}
                    className="text-sm text-slate-400 hover:text-white transition-colors"
                  >
                    ✕ Clear All Inputs
                  </button>
                  <button
                    className="text-sm border border-ink-500 text-slate-500 rounded-lg px-3 py-1.5 cursor-not-allowed"
                    disabled
                  >
                    Save as Preset
                  </button>
                </div>
              )}
            </div>
          )}
          {browserVisible && (
            <div className="absolute inset-0 grid place-items-center text-slate-700 text-sm pointer-events-none">
              Facebook is shown here. Use “Hide Facebook” to return to settings.
            </div>
          )}
        </main>

        {resultsOpen && <PreviewPanel />}
      </div>
    </div>
  );
}
