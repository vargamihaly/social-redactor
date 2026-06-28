// Types shared between the Electron main process and the React renderer.

export type CategoryKey = "COMMENTSCLUSTER" | "GROUPPOSTS" | "POSTSCLUSTER";

export interface CategoryDef {
  key: CategoryKey;
  slug: string;
  label: string;
}

export type Mode = "preview" | "delete" | "review" | "schedule";

export type ExtendedMode = "off" | "yearly" | "monthly";

export interface RunConfig {
  category: CategoryKey;
  /** YYYY-MM-DD inclusive, oldest. */
  from: string;
  /** YYYY-MM-DD inclusive, newest. */
  to: string;
  mode: Mode;
  extended: ExtendedMode;
  keywords: string[];
  /** 0 = unlimited. */
  max: number;
}

export type CandidatePosition = "older" | "newer" | "inside";

export interface Candidate {
  id: string;
  key: string;
  dateText: string;
  dateIso: string;
  position: CandidatePosition;
  hasActionControl: boolean;
  preview: string;
}

export type EngineEventType =
  | "status"
  | "scan"
  | "candidate"
  | "deleted"
  | "delete_failed"
  | "skip"
  | "empty"
  | "stalled"
  | "summary"
  | "auth"
  | "error";

export interface EngineEvent {
  type: EngineEventType;
  at: string;
  scan?: string;
  message?: string;
  candidate?: Candidate;
  /** For review mode: candidate awaiting user decision. */
  awaitingDecision?: boolean;
  totals?: { seen: number; deleted: number };
}

export type AuthState = "ready" | "login" | "checkpoint" | "unavailable";
