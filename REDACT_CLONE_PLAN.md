# Redact Clone — Facebook POC — Implementation Plan

## Context

The user wants a **proof-of-concept clone of [Redact](https://redact.dev)**, scoped to **Facebook only**. Redact is a privacy tool that mass-deletes a user's own social-media content (posts, comments, likes, etc.) entirely on-device, with preview/scheduling/filtering, wrapped in an Electron desktop GUI (reference screenshots: add-account modal, connect-Facebook modal, Advanced deletion screen, Easy deletion screen).

The current repo is a **headless CLI Playwright script** (`scripts/delete-facebook-comments.mjs`) that already deletes Facebook Activity Log **comments** and **group posts** by date range, with a dry-run default, robust DOM-based candidate detection, Hungarian/English label handling, and JSONL logging. This plan rebuilds that capability as a **Redact-style Electron desktop app** that matches the screenshots, while reusing the script's proven in-page detection/deletion algorithms.

Intended outcome: a runnable Electron app where the user connects Facebook via an embedded login, picks content categories + a date range + a mode, and previews or deletes their own content — visually matching Redact.

## Locked Decisions (from clarifying Q&A)

| Topic | Decision |
|---|---|
| Form factor | **Electron desktop app** (match screenshots) |
| Login + engine | **Embedded in-app webview login** — Electron `BrowserView` hosts facebook.com; no Playwright at runtime. Credentials go straight to Facebook; session stays in the local partition. |
| Categories | **Posts, Comments, Group posts** |
| Features in POC | Core bulk delete + date range (Absolute/Relative) + categories; **Preview / Deletion / Review&Delete** modes; **keyword + filter targeting** |
| Out of POC (phase 2) | Scheduling, Disappearing Mode, Local Archive, Presets, multi-service, Data Brokers, premium gating, Easy/Advanced split (build Advanced first) |
| UI stack | Vite + React + TypeScript + Tailwind, dark theme |

## Redact Feature Reference (researched — what we mirror)

- **On-device, no server**: app connects directly to the platform; logins/content/history never leave the machine. → Electron `BrowserView` on facebook.com; our code never reads credentials.
- **Content categories** (Facebook): posts, comments, likes, tags, friends, photos/videos. → POC = posts, comments, group posts.
- **Date filtering**: Absolute (specific from→to dates) and Relative (presets: Yesterday / Week / Month / Year / All time → Now). → Map to existing `makeRange` / `--by-month` / `--by-year`.
- **Keyword/content filtering**: only delete content containing given words/phrases. → Filter candidates by normalized text match.
- **Preview Mode**: review exactly what will be deleted before anything is removed. → Existing dry-run.
- **Modes**: Preview / Deletion (no preview) / Review & Delete (confirm items) / Schedule (recurring). → POC builds first three; Schedule stubbed.
- **Extended Mode** (Facebook-specific): Off / Yearly / Monthly — works around Facebook not loading all old content. → Maps to existing `--by-year` / `--by-month` scanning.
- **Phase-2 features**: Local Archive (save copy before delete), Disappearing Mode (auto-delete content older than a preservation window, min 24h), Scheduled recurring deletion (every 3/6/12 months or custom).

## Architecture

```
+-------------------------------------------------------------+
|  Electron Main process                                       |
|   - window + Redact-style chrome                             |
|   - BrowserView: facebook.com (persisted partition)  <----- user logs in here
|   - Automation engine (orchestrator)                         |
|       injects in-page JS via webContents.executeJavaScript   |
|       scroll via sendInputEvent / injected JS                |
|       delete via injected clicks                             |
|   - IPC hub  <--->  Renderer                                 |
+-------------------------------------------------------------+
                 ^  IPC (config, start/stop, live events)
                 v
+-------------------------------------------------------------+
|  Renderer (React)  = the Redact UI                          |
|   sidebar / account / category tabs / date range /          |
|   deletion options / mode cards / live preview + log panel  |
+-------------------------------------------------------------+
```

Key principle: **all DOM detection logic runs inside the Facebook page** (same as today's `page.evaluate` blocks). Only the *driver* changes from Playwright locators to Electron `webContents.executeJavaScript` + `sendInputEvent`.

## File Layout (new)

```
facebook script/
  scripts/delete-facebook-comments.mjs      # keep as reference / CLI fallback
  app/
    package.json                            # electron + builder
    electron/
      main.ts                               # app + window + BrowserView lifecycle
      preload.ts                            # contextBridge IPC API
      engine/
        inpage.js                           # PORTED pure-DOM detection (no Playwright)
        orchestrator.ts                     # scan loop, modes, keyword filter, scroll
        facebook.ts                         # category URLs, login/checkpoint detection
        types.ts
    src/                                    # React renderer
      App.tsx
      components/{Sidebar,AccountHeader,CategoryTabs,DateRange,DeletionOptions,ModeCards,PreviewPanel,LogPanel}.tsx
      store.ts                              # config state (zustand)
    index.html  vite.config.ts  tailwind.config.js
  REDACT_CLONE_PLAN.md                       # this plan
```

## Engine: porting from the existing script

Extract the in-page algorithms (currently inside `page.evaluate`) into `app/electron/engine/inpage.js` as plain functions attached to `window.__fbCleaner`, then call them with `webContents.executeJavaScript`. Reuse, by reference:

- `findNextCandidate` body — `scripts/delete-facebook-comments.mjs:504` (the whole `page.evaluate` DOM walk, `isVisible`, `looksLikeLayoutText`, `looksLikeSectionWrapper`, menu-pass + node-pass, containment dedupe).
- `parseFacebookDate` + `MONTHS` + `parsedDate` — `:900`, `:26`, `:1027`.
- `isTargetActivity` / `isCommentActivity` / `isGroupPostsActivity` — `:1009`.
- `normalizeCandidateKeyText` / `makeCandidateKey` — `:988`.
- `scanCurrentFeed` loop + stall logic — `:717` → reimplement as `orchestrator.ts`.
- `getScrollState` / `scrollActivityPage` — `:818`, `:847` → injected JS; wheel via `view.webContents.sendInputEvent({type:'mouseWheel', ...})`.
- `deleteCandidate` + `clickByText` + `clickLikelyMenuButton` + `MENU_LABELS`/`DELETE_TEXTS`/`CONFIRM_TEXTS` — `:1039`, `:1140`, `:1064`, `:81-115` → injected JS that locates by `data-fb-cleaner-id`, opens menu, clicks delete/confirm text.
- `getAuthState` / `hasLoginInput` / `isUnavailablePage` — `:464`, `:487`, `:454` → `facebook.ts`.
- `makeActivityUrl` + category map — `:319`, `:11`.

## Category specifics

| Category | Activity Log `category_key` | Status |
|---|---|---|
| Comments | `COMMENTSCLUSTER` | exists |
| Group posts | `GROUPPOSTS` | exists |
| Posts | **to confirm** (likely `POSTSCLUSTER`) | **build-time discovery task** |

## Modes (mapping)

- **Preview** → scan + mark green + stream candidates to the UI list; no deletion (today's dry-run).
- **Deletion** → scan + delete each in-range candidate; honors `--max` equivalent.
- **Review & Delete** → scan, stream each candidate to UI, user toggles keep/delete per item, then delete confirmed set.
- **Schedule** → UI present but disabled/"phase 2" in POC.

## Date range (UI → engine)

- **Absolute**: two date pickers (from→to) → `makeRange`.
- **Relative**: starting-point presets (Yesterday/Week/Month/Year/All time) + endpoint (Now) → compute from→to.
- **Extended Mode** Off/Yearly/Monthly → feed mode vs `--by-year` vs `--by-month` scanning.

## Keyword + filter targeting

After a candidate passes date+category filters, additionally require its normalized text to contain at least one user keyword (case-insensitive, NFC-normalized) when keywords are set. Hook in at the `findNextCandidate` result-handling stage (mirrors `:687`). Phase-2 hooks left for media/link/reaction filters.

## Implementation Steps

1. **Step 0** — create `REDACT_CLONE_PLAN.md` in repo root (this file).
2. Scaffold `app/`: Electron + Vite + React + TS + Tailwind; blank window boots.
3. Add `BrowserView` hosting `facebook.com` with a persisted partition; "Connect Facebook" flow + login/checkpoint detection ported from `getAuthState`.
4. Port `inpage.js` (detection + date parse + filters + scroll + delete helpers); `node --check`.
5. Build `orchestrator.ts`: scan loop, mode handling, keyword filter, `--max` cap, stall detection; emit IPC events.
6. Build renderer UI to match screenshots: sidebar, account header (Easy/Advanced toggle — Advanced first), category tabs, Absolute/Relative date range, Deletion Options (Extended Mode + keywords), 4 mode cards, Start button.
7. Wire IPC end-to-end: config from UI → orchestrator → live events → PreviewPanel + LogPanel.
8. Discover + implement **Posts** category (key + text filter).
9. Implement Review & Delete per-item confirm UI.
10. Polish: green/blue/gray/red markers in embedded view, summary line, JSONL log retained.

## Verification

- `node --check app/electron/engine/inpage.js` and `npm run build` (renderer) pass.
- `npm run dev` launches the Electron app; "Connect Facebook" opens FB login in the embedded view; after login the category screen shows.
- **Preview** on a narrow month lists candidates in the UI and outlines them green in the embedded view; count matches the current CLI dry-run for the same range.
- **Keyword filter**: adding a keyword narrows the preview list to matching items only.
- **Review & Delete**: confirm a single item → it deletes; verify removed in the embedded view.
- **Deletion mode** with a max-1 equivalent deletes exactly one comment, logged.
- Cross-check Posts category against a manual Activity Log → Posts view.

## Risks / Mitigations

- **Electron automation lacks Playwright auto-wait** → add small polling helpers (waitFor injected predicate) around menu/confirm clicks.
- **Facebook DOM volatility** → detection already DOM-shape-based, not class-based; keep label lists (EN+HU) and wrapper filters.
- **Posts `category_key` unknown** → explicit discovery task before wiring (step 8).
- **Checkpoints / rate limits** → preserve manual-pause behavior; never bypass security; dry-run/Preview remains the default mode.
- **Scope creep** → Scheduling/Disappearing/Archive/Presets explicitly deferred to phase 2.
