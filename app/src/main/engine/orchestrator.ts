// Scan/delete orchestrator. Drives the embedded Facebook BrowserView by
// injecting inpage.js and calling window.__fbCleaner over executeJavaScript.
// Reimplements scanCurrentFeed from scripts/delete-facebook-comments.mjs.

import type { WebContents } from "electron";
import inpageSource from "./inpage.js?raw";
import {
  CATEGORIES,
  DEFAULT_PROFILE_ID,
  listMonthsNewestFirst,
  listYearsNewestFirst,
  makeActivityUrl,
  makeRange
} from "./facebook";
import { isSkip, type FindNextResult, type ScrollStepResult } from "./types";
import type { Candidate, EngineEvent, RunConfig } from "../../shared/types";

const SLOW_MS = 700;
const LOAD_WAIT_MS = 2200;

interface ScanLimits {
  maxScrolls: number;
  stallScrolls: number;
  stopOnOlder: boolean;
}

const FEED_LIMITS: ScanLimits = { maxScrolls: 800, stallScrolls: 80, stopOnOlder: true };
const YEAR_LIMITS: ScanLimits = { maxScrolls: 500, stallScrolls: 12, stopOnOlder: false };
const MONTH_LIMITS: ScanLimits = { maxScrolls: 30, stallScrolls: 3, stopOnOlder: false };

// Stop a scan once nothing new appears for this long (end of content reached).
const IDLE_STOP_MS = 5000;
// When the page can no longer scroll, retry quickly so the idle timer fires ~5s.
const SHORT_WAIT_MS = 700;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Orchestrator {
  private cancelled = false;
  private running = false;
  private pendingDecision: ((keep: boolean) => void) | null = null;

  constructor(
    private readonly wc: WebContents,
    private readonly emit: (event: EngineEvent) => void
  ) {}

  get isRunning() {
    return this.running;
  }

  stop() {
    this.cancelled = true;
    // Unblock a review that is waiting on a user decision.
    if (this.pendingDecision) {
      this.pendingDecision(true);
      this.pendingDecision = null;
    }
  }

  /** Renderer answers a review prompt: keep=true skips, keep=false deletes. */
  decide(keep: boolean) {
    if (this.pendingDecision) {
      const resolve = this.pendingDecision;
      this.pendingDecision = null;
      resolve(keep);
    }
  }

  private async evalJs<T>(code: string): Promise<T> {
    return this.wc.executeJavaScript(code, true) as Promise<T>;
  }

  private async ensureInjected() {
    const installed = await this.evalJs<string>(
      "(window.__fbCleaner && window.__fbCleaner.__installed) ? 'yes' : 'no'"
    ).catch(() => "no");
    if (installed !== "yes") {
      await this.evalJs(inpageSource);
    }
  }

  private async initEngine(config: RunConfig, rangeStartMs: number, rangeEndMs: number) {
    await this.ensureInjected();
    const initArg = {
      rangeStartMs,
      rangeEndMs,
      categoryKey: config.category,
      filterActivities: true,
      keywords: config.keywords,
      slowMs: SLOW_MS
    };
    await this.evalJs(`window.__fbCleaner.init(${JSON.stringify(initArg)})`);
  }

  private now() {
    return new Date().toISOString();
  }

  private emitStatus(message: string) {
    this.emit({ type: "status", at: this.now(), message });
  }

  async run(config: RunConfig, profileIdInput?: string) {
    if (this.running) return;
    this.running = true;
    this.cancelled = false;
    const profileId = profileIdInput || DEFAULT_PROFILE_ID;
    const totals = { seen: 0, deleted: 0 };

    try {
      const range = makeRange(config.from, config.to);
      const rangeStartMs = range.start.getTime();
      const rangeEndMs = range.end.getTime();
      const category = CATEGORIES[config.category];

      this.emitStatus(
        `${config.mode.toUpperCase()} ${category.label} ${config.from} → ${config.to}`
      );

      if (config.extended === "monthly") {
        for (const month of listMonthsNewestFirst(range)) {
          if (this.cancelled) break;
          const label = `${month.year}-${String(month.month).padStart(2, "0")}`;
          await this.navigate(makeActivityUrl(profileId, category.key, month), label);
          await this.initEngine(config, rangeStartMs, rangeEndMs);
          const stop = await this.scanFeed(config, totals, label, MONTH_LIMITS);
          if (stop === "max") break;
        }
      } else if (config.extended === "yearly") {
        for (const year of listYearsNewestFirst(range)) {
          if (this.cancelled) break;
          const label = String(year);
          await this.navigate(makeActivityUrl(profileId, category.key, { year }), label);
          await this.initEngine(config, rangeStartMs, rangeEndMs);
          const stop = await this.scanFeed(config, totals, label, YEAR_LIMITS);
          if (stop === "max") break;
        }
      } else {
        await this.navigate(makeActivityUrl(profileId, category.key), "feed");
        await this.initEngine(config, rangeStartMs, rangeEndMs);
        await this.scanFeed(config, totals, "feed", FEED_LIMITS);
      }

      this.emit({
        type: "summary",
        at: this.now(),
        message: `Done. seen=${totals.seen} deleted=${totals.deleted} mode=${config.mode}`,
        totals
      });
    } catch (err) {
      this.emit({
        type: "error",
        at: this.now(),
        message: err instanceof Error ? err.message : String(err)
      });
    } finally {
      this.running = false;
    }
  }

  private async navigate(url: string, label: string) {
    this.emit({ type: "scan", at: this.now(), scan: label, message: `open ${label}` });
    await this.wc.loadURL(url).catch(() => {});
    await sleep(LOAD_WAIT_MS);
  }

  private toCandidate(res: Exclude<FindNextResult, null>): Candidate {
    const r = res as Candidate;
    return {
      id: r.id,
      key: r.key,
      dateText: r.dateText,
      dateIso: r.dateIso,
      position: r.position,
      hasActionControl: r.hasActionControl,
      preview: r.preview
    };
  }

  private async mark(id: string, status: "dry" | "new" | "old" | "failed") {
    await this.evalJs(`window.__fbCleaner.mark(${JSON.stringify(id)}, ${JSON.stringify(status)})`).catch(
      () => {}
    );
  }

  private async deleteRow(id: string): Promise<boolean> {
    return this.evalJs<boolean>(
      `window.__fbCleaner.deleteCandidate(${JSON.stringify(id)})`
    ).catch(() => false);
  }

  private async scanFeed(
    config: RunConfig,
    totals: { seen: number; deleted: number },
    label: string,
    limits: ScanLimits
  ): Promise<"max" | "older" | "empty" | "stalled" | "maxscroll" | "done"> {
    let olderRun = 0;
    let unchanged = 0;
    let scrollMoves = 0;
    let matched = 0;
    let lastState = "";
    let lastProgressAt = Date.now();

    while (!this.cancelled) {
      const res = await this.evalJs<FindNextResult>("window.__fbCleaner.findNext()").catch(
        () => null
      );

      if (res) {
        // Any row activity (candidate, skip, or a review wait) counts as progress.
        lastProgressAt = Date.now();
        if (isSkip(res)) {
          this.emit({
            type: "skip",
            at: this.now(),
            scan: label,
            message: `skip (${res.reason}) ${res.dateText}: ${res.preview}`
          });
          continue;
        }

        const candidate = this.toCandidate(res);
        matched += 1;
        totals.seen += 1;

        if (candidate.position === "older") {
          olderRun += 1;
          await this.mark(candidate.id, "old");
          this.emit({ type: "candidate", at: this.now(), scan: label, candidate });
        } else if (candidate.position === "newer") {
          olderRun = 0;
          await this.mark(candidate.id, "new");
          this.emit({ type: "candidate", at: this.now(), scan: label, candidate });
        } else {
          olderRun = 0;
          await this.handleInRange(config, candidate, totals, label);
        }

        if (config.max > 0 && totals.deleted >= config.max) return "max";
        if (limits.stopOnOlder && olderRun >= 12) {
          this.emitStatus(`Reached content older than the requested range.`);
          return "older";
        }
        continue;
      }

      const empty = await this.evalJs<boolean>(
        "window.__fbCleaner.hasNoVisibleActivity()"
      ).catch(() => false);
      if (empty) {
        this.emit({ type: "empty", at: this.now(), scan: label, message: `empty ${label}` });
        return "empty";
      }

      const sstate = await this.evalJs<string>("window.__fbCleaner.scrollState()").catch(() => "");
      const changed = sstate !== lastState;
      if (changed) {
        unchanged = 0;
        lastProgressAt = Date.now(); // page grew (lazy-load) = progress
      } else {
        unchanged += 1;
      }
      lastState = sstate;

      // Primary stop: no new rows and no scroll growth for IDLE_STOP_MS (~5s).
      if (Date.now() - lastProgressAt >= IDLE_STOP_MS) {
        this.emit({
          type: "stalled",
          at: this.now(),
          scan: label,
          message:
            matched > 0
              ? `Finished ${label}: no new content for ${IDLE_STOP_MS / 1000}s.`
              : `Stopped ${label}: no content found within ${IDLE_STOP_MS / 1000}s.`
        });
        return "stalled";
      }
      if (unchanged >= limits.stallScrolls) {
        this.emit({
          type: "stalled",
          at: this.now(),
          scan: label,
          message:
            matched > 0
              ? `Finished ${label}: no more rows after ${unchanged} tries.`
              : `Stopped ${label}: no scroll progress after ${unchanged} tries.`
        });
        return "stalled";
      }
      if (scrollMoves >= limits.maxScrolls) {
        this.emitStatus(`Stopped ${label}: max scrolls (${limits.maxScrolls}).`);
        return "maxscroll";
      }

      scrollMoves += 1;
      const sr = await this.evalJs<ScrollStepResult>("window.__fbCleaner.scrollStep()").catch(
        () => null
      );
      const moved = sr?.moved ?? 0;
      if (sr) {
        // Supplementary physical wheel; the in-page scrollStep already moved things.
        this.wc.sendInputEvent({
          type: "mouseWheel",
          x: sr.wheelX,
          y: sr.wheelY,
          deltaX: 0,
          deltaY: -1200,
          canScroll: true
        } as Electron.MouseWheelInputEvent);
        if (moved > 0) lastProgressAt = Date.now();
        if (scrollMoves % 5 === 0 || moved === 0) {
          this.emit({
            type: "scan",
            at: this.now(),
            scan: label,
            message: `scroll=${scrollMoves} moved=${moved} stall=${unchanged}`
          });
        }
      }
      // At the bottom (moved=0) retry fast so the idle timer can fire; otherwise
      // give Facebook time to lazy-load more rows.
      await sleep(moved > 0 ? LOAD_WAIT_MS : SHORT_WAIT_MS);
    }
    return "done";
  }

  private async handleInRange(
    config: RunConfig,
    candidate: Candidate,
    totals: { seen: number; deleted: number },
    label: string
  ) {
    if (config.mode === "preview") {
      await this.mark(candidate.id, "dry");
      this.emit({ type: "candidate", at: this.now(), scan: label, candidate });
      return;
    }

    if (config.mode === "review") {
      await this.mark(candidate.id, "dry");
      this.emit({
        type: "candidate",
        at: this.now(),
        scan: label,
        candidate,
        awaitingDecision: true
      });
      const keep = await new Promise<boolean>((resolve) => {
        this.pendingDecision = resolve;
      });
      if (this.cancelled) return;
      if (keep) {
        this.emit({
          type: "skip",
          at: this.now(),
          scan: label,
          message: `kept ${candidate.dateText}`
        });
        return;
      }
      // fallthrough to delete
    }

    // delete mode, or review→delete
    const ok = await this.deleteRow(candidate.id);
    if (ok) {
      totals.deleted += 1;
      this.emit({ type: "deleted", at: this.now(), scan: label, candidate, totals });
    } else {
      await this.mark(candidate.id, "failed");
      this.emit({ type: "delete_failed", at: this.now(), scan: label, candidate });
    }
    await sleep(SLOW_MS);
  }
}
