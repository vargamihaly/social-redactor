// Engine-internal shapes returned by window.__fbCleaner (injected inpage.js).
import type { CandidatePosition } from "../../shared/types";

export interface RawCandidate {
  id: string;
  key: string;
  dateText: string;
  dateIso: string;
  position: CandidatePosition;
  hasActionControl: boolean;
  preview: string;
}

export interface SkipResult {
  skip: true;
  reason: "non_target" | "keyword";
  dateText: string;
  preview: string;
}

export type FindNextResult = RawCandidate | SkipResult | null;

export function isSkip(r: FindNextResult): r is SkipResult {
  return !!r && (r as SkipResult).skip === true;
}

export interface ScrollStepResult {
  moved: number;
  scrollables: number;
  wheelX: number;
  wheelY: number;
}
