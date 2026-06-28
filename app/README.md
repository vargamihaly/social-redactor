# Redact Clone — Facebook POC (Electron)

A Redact-style desktop app that previews/deletes your own Facebook Activity Log
content (Posts, Comments, Group posts) by date range, with keyword targeting and
Preview / Deletion / Review modes. Login happens in an **embedded** Facebook
window — credentials go straight to Facebook; this app never sees them.

See `../REDACT_CLONE_PLAN.md` for the full design.

## Run

```powershell
npm install
npm run dev
```

1. Click **Connect Facebook**, log in inside the embedded window (approve on your
   other device if asked).
2. Click **Hide Facebook** to return to settings.
3. Pick a category tab, a date range, deletion options, and a mode.
4. **Preview** lists candidates and outlines them green in the embedded view.
   **Review & Delete** asks per item. **Deletion** deletes directly (use the
   *Max deletions* safety cap for a pilot).

## Build

```powershell
npm run build        # electron-vite build (main + preload + renderer)
npm run check:engine # node --check on the injected in-page engine
npm run typecheck    # optional: tsc type check
```

## Architecture

- `src/main/index.ts` — window + embedded Facebook `BrowserView` + IPC.
- `src/main/engine/inpage.js` — DOM detection/delete/scroll injected into Facebook
  (ported from `../scripts/delete-facebook-comments.mjs`).
- `src/main/engine/orchestrator.ts` — scan loop, modes, keyword filter, events.
- `src/main/engine/facebook.ts` — Activity Log URLs + date-range helpers.
- `src/renderer/` — React UI (sidebar, category tabs, date range, mode cards,
  live results + log).

## Notes / limitations (POC)

- Posts uses `category_key=POSTSCLUSTER` as a working assumption — confirm against
  Activity Log → Posts and refine `isPostActivity` in `inpage.js` if needed.
- Scheduling, Disappearing Mode, Local Archive, Presets are intentionally
  deferred (phase 2).
- Dry-run/Preview is the safe default. Real deletion needs Deletion/Review mode.
