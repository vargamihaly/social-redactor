import { create } from "zustand";
import type {
  CategoryKey,
  Candidate,
  EngineEvent,
  ExtendedMode,
  Mode,
  RunConfig
} from "../../shared/types";

export type DateKind = "absolute" | "relative";
export type EasyAdvanced = "easy" | "advanced";

export type RowStatus = "preview" | "older" | "newer" | "review" | "deleted" | "failed";

export interface ResultRow {
  candidate: Candidate;
  status: RowStatus;
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgo(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

function monthsAgo(n: number): string {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 10);
}

function yearsAgo(n: number): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - n);
  return d.toISOString().slice(0, 10);
}

export type StartPreset = "yesterday" | "week" | "month" | "year" | "alltime";
export type EndPreset = "yesterday" | "week" | "month" | "year" | "now";

export function startPresetDate(p: StartPreset): string {
  switch (p) {
    case "yesterday":
      return daysAgo(1);
    case "week":
      return daysAgo(7);
    case "month":
      return monthsAgo(1);
    case "year":
      return yearsAgo(1);
    case "alltime":
      return "2010-01-01";
  }
}

export function endPresetDate(p: EndPreset): string {
  switch (p) {
    case "now":
      return todayStr();
    case "yesterday":
      return daysAgo(1);
    case "week":
      return daysAgo(7);
    case "month":
      return monthsAgo(1);
    case "year":
      return yearsAgo(1);
  }
}

interface State {
  easyAdvanced: EasyAdvanced;
  category: CategoryKey;
  mode: Mode;
  extended: ExtendedMode;
  keywords: string[];
  max: number;

  dateKind: DateKind;
  /** Older bound, YYYY-MM-DD. */
  startDate: string;
  /** Newer bound, YYYY-MM-DD ('' = now). */
  endDate: string;

  browserVisible: boolean;
  resultsOpen: boolean;
  hasConnected: boolean;
  authReady: boolean;
  running: boolean;

  rows: ResultRow[];
  logs: string[];
  pendingReview: Candidate | null;
  totals: { seen: number; deleted: number };

  // actions
  setEasyAdvanced: (v: EasyAdvanced) => void;
  setCategory: (c: CategoryKey) => void;
  setMode: (m: Mode) => void;
  setExtended: (e: ExtendedMode) => void;
  addKeyword: (k: string) => void;
  removeKeyword: (k: string) => void;
  setMax: (n: number) => void;
  setDateKind: (k: DateKind) => void;
  setStartDate: (d: string) => void;
  setEndDate: (d: string) => void;

  ingestEvent: (e: EngineEvent) => void;

  connect: () => Promise<void>;
  setBrowserVisible: (v: boolean) => void;
  setResultsOpen: (v: boolean) => void;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  decide: (keep: boolean) => Promise<void>;
  clearInputs: () => void;
}

export const useStore = create<State>((set, get) => ({
  easyAdvanced: "advanced",
  category: "COMMENTSCLUSTER",
  mode: "preview",
  extended: "off",
  keywords: [],
  max: 0,

  dateKind: "absolute",
  startDate: monthsAgo(1),
  endDate: "",

  browserVisible: false,
  resultsOpen: false,
  hasConnected: false,
  authReady: false,
  running: false,

  rows: [],
  logs: [],
  pendingReview: null,
  totals: { seen: 0, deleted: 0 },

  setEasyAdvanced: (v) => set({ easyAdvanced: v }),
  setCategory: (c) => set({ category: c }),
  setMode: (m) => set({ mode: m }),
  setExtended: (e) => set({ extended: e }),
  addKeyword: (k) =>
    set((s) => (k && !s.keywords.includes(k) ? { keywords: [...s.keywords, k] } : {})),
  removeKeyword: (k) => set((s) => ({ keywords: s.keywords.filter((x) => x !== k) })),
  setMax: (n) => set({ max: Number.isFinite(n) && n >= 0 ? n : 0 }),
  setDateKind: (k) => set({ dateKind: k }),
  setStartDate: (d) => set({ startDate: d }),
  setEndDate: (d) => set({ endDate: d }),

  ingestEvent: (e) =>
    set((s) => {
      const logs = [...s.logs];
      const pushLog = (msg?: string) => {
        if (msg) logs.push(`${e.at.slice(11, 19)}  ${msg}`);
      };

      let rows = s.rows;
      let pendingReview = s.pendingReview;
      let running = s.running;
      let totals = s.totals;

      const upsert = (candidate: Candidate, status: RowStatus) => {
        const idx = rows.findIndex((r) => r.candidate.key === candidate.key);
        if (idx === -1) rows = [...rows, { candidate, status }];
        else {
          rows = rows.slice();
          rows[idx] = { candidate, status };
        }
      };

      switch (e.type) {
        case "candidate":
          if (e.candidate) {
            if (e.awaitingDecision) {
              pendingReview = e.candidate;
              upsert(e.candidate, "review");
            } else {
              const status: RowStatus =
                e.candidate.position === "older"
                  ? "older"
                  : e.candidate.position === "newer"
                    ? "newer"
                    : "preview";
              upsert(e.candidate, status);
            }
          }
          break;
        case "deleted":
          if (e.candidate) upsert(e.candidate, "deleted");
          if (e.totals) totals = e.totals;
          if (s.pendingReview && e.candidate?.key === s.pendingReview.key) pendingReview = null;
          break;
        case "delete_failed":
          if (e.candidate) upsert(e.candidate, "failed");
          break;
        case "skip":
          pushLog(e.message);
          if (s.pendingReview && e.message?.startsWith("kept")) pendingReview = null;
          break;
        case "summary":
          pushLog(e.message);
          if (e.totals) totals = e.totals;
          running = false;
          pendingReview = null;
          break;
        case "error":
          pushLog(`ERROR: ${e.message}`);
          running = false;
          break;
        default:
          pushLog(e.message);
      }

      return { logs: logs.slice(-500), rows, pendingReview, running, totals };
    }),

  connect: async () => {
    await window.redact.connectFacebook();
    set({ browserVisible: true, hasConnected: true });
    const auth = await window.redact.getAuthState();
    set({ authReady: auth === "ready" });
  },

  setBrowserVisible: (v) => {
    void window.redact.setBrowserVisible(v);
    set({ browserVisible: v });
  },

  setResultsOpen: (v) => {
    void window.redact.setResultsOpen(v);
    set({ resultsOpen: v });
  },

  start: async () => {
    const s = get();
    const from = s.endDate || todayStr();
    const to = s.startDate || "2010-01-01";
    const config: RunConfig = {
      category: s.category,
      from,
      to,
      mode: s.mode,
      extended: s.extended,
      keywords: s.keywords,
      max: s.max
    };
    set({
      running: true,
      rows: [],
      logs: [],
      pendingReview: null,
      totals: { seen: 0, deleted: 0 },
      resultsOpen: true,
      browserVisible: true
    });
    await window.redact.setResultsOpen(true);
    await window.redact.run(config);
  },

  stop: async () => {
    await window.redact.stop();
    set({ running: false, pendingReview: null });
  },

  decide: async (keep) => {
    await window.redact.decide(keep);
    set({ pendingReview: null });
  },

  clearInputs: () =>
    set({
      keywords: [],
      max: 0,
      extended: "off",
      startDate: monthsAgo(1),
      endDate: "",
      rows: [],
      logs: []
    })
}));
