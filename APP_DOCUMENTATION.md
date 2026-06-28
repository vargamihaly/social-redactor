# Facebook Activity Cleaner Documentation

## Agent Quick Context

This project is a local Playwright automation for the owner's Facebook Activity Log.
It finds and optionally deletes the owner's own Facebook activity rows.

Current supported categories:

- Comments: `COMMENTSCLUSTER`
- Group posts/comments: `GROUPPOSTS`

Default behavior is always dry-run. Real deletion requires `--delete`.

Never suggest bulk delete before a matching dry-run has been reviewed. Prefer small pilots:

```powershell
--delete --max=1
--delete --max=5
```

The user uses Hungarian Facebook UI. Important observed labels:

- Delete menu item: `Törlés`
- Activity log comments page: `Hozzászólások`
- Group posts/comments page: `Csoportbejegyzések és -hozzászólások`
- Empty state: `Nincs megjeleníthető tartalom`

## Purpose

The app automates cleanup of old Facebook Activity Log entries by:

1. Opening Facebook in a persistent Chromium profile.
2. Navigating to a selected Activity Log category.
3. Scanning visible rows by date.
4. Filtering rows to the requested date range and category.
5. Logging all candidate rows.
6. In dry-run mode, marking rows green in the browser.
7. In delete mode, opening each row's `...` menu, clicking delete, and confirming.

## Safety Model

The script is intentionally conservative:

- Dry-run is default.
- Delete requires explicit `--delete`.
- `--max=N` limits actual deletions.
- Runs headed by default, so the browser is visible.
- A persistent profile avoids repeated login attempts.
- Facebook checkpoint/login pages pause the script and ask the user to finish login manually.
- The script does not bypass captchas, checkpoints, approvals, rate limits, or account security.
- Candidate rows are logged before action.
- Failed deletes are logged and visually marked red.

Recommended deletion flow:

```powershell
# 1. Dry-run a narrow range.
node scripts/delete-facebook-comments.mjs --from=2025-12 --to=2025-12 --by-month

# 2. Verify candidates in console and browser.

# 3. Delete one row.
node scripts/delete-facebook-comments.mjs --from=2025-12 --to=2025-12 --by-month --delete --max=1

# 4. If successful, increase gradually.
node scripts/delete-facebook-comments.mjs --from=2025-12 --to=2025-01 --by-month --delete --max=5
```

## Project Layout

```text
facebook script/
  package.json
  package-lock.json
  README.md
  APP_DOCUMENTATION.md
  scripts/
    delete-facebook-comments.mjs
  reports/
    facebook-comment-delete-log.jsonl
    debug-*.html
    debug-*.png
  .facebook-profile/
    Playwright persistent browser profile
```

Important generated/private paths:

- `.facebook-profile/`: logged-in browser profile. Do not commit or share.
- `reports/facebook-comment-delete-log.jsonl`: JSONL activity/deletion log. May contain personal text.
- `reports/debug-*.html` and `reports/debug-*.png`: debug captures. May contain personal Facebook data.

## Setup

```powershell
npm.cmd install
npm.cmd run install:browsers
```

If login approval is needed:

```powershell
npm.cmd run login
```

The browser opens. The user logs in, approves Facebook on the other device, waits until Facebook is fully loaded, then presses Enter in the terminal.

## Main Commands

Comments dry-run:

```powershell
npm.cmd run dry-run
npm.cmd run dry-run:2025
npm.cmd run dry-run:months
npm.cmd run dry-run:years
```

Group posts/comments dry-run:

```powershell
npm.cmd run dry-run:group-posts
npm.cmd run dry-run:group-posts:2025
```

Manual navigation mode:

```powershell
npm.cmd run manual
node scripts/delete-facebook-comments.mjs --category=group-posts --manual
```

Delete commands:

```powershell
npm.cmd run delete
npm.cmd run delete:group-posts
```

Prefer explicit safer commands:

```powershell
node scripts/delete-facebook-comments.mjs --from=2025-12 --to=2025-01 --by-month --delete --max=5
node scripts/delete-facebook-comments.mjs --category=group-posts --from=2025-12 --to=2025-01 --by-month --delete --max=5
```

## CLI Flags

Range:

```text
--from=YYYY-MM      Newest inclusive month. Default: 2026-04.
--to=YYYY-MM        Oldest inclusive month. Default: 2010-01.
```

Mode:

```text
--delete            Actually delete. Without this, dry-run only.
--max=N             Stop after N successful deletions. 0 means unlimited.
--headless          Run hidden. Not recommended.
```

Category:

```text
--category=comments
--category=group-posts
--category-key=COMMENTSCLUSTER
--category-key=GROUPPOSTS
--include-non-comments
--include-non-activities
```

Scanning:

```text
--by-month
--by-year
--max-scrolls=800
--stall-scrolls=80
--year-max-scrolls=500
--year-stall-scrolls=12
--month-max-scrolls=30
--month-stall-scrolls=3
--progress-every=5
--load-wait-ms=2200
--slow-ms=1200
```

Session/navigation:

```text
--login-only
--manual
--keep-open
--profile-id=100000561661002
--profile-dir=.facebook-profile
--start-url=<facebook activity log url>
```

## Category URLs

Comments:

```text
https://www.facebook.com/100000561661002/allactivity?activity_history=false&category_key=COMMENTSCLUSTER&manage_mode=false&should_load_landing_page=false
```

Group posts/comments:

```text
https://www.facebook.com/100000561661002/allactivity?activity_history=false&category_key=GROUPPOSTS&manage_mode=false&should_load_landing_page=false
```

Month filters append:

```text
&year=2025&month=12
```

## Typical Workflows

### Delete Comments For 2025

```powershell
npm.cmd run dry-run:2025
node scripts/delete-facebook-comments.mjs --from=2025-12 --to=2025-01 --by-month --delete --max=1
node scripts/delete-facebook-comments.mjs --from=2025-12 --to=2025-01 --by-month --delete --max=5
node scripts/delete-facebook-comments.mjs --from=2025-12 --to=2025-01 --by-month --delete
```

### Delete Group Posts/Comments For 2025

```powershell
npm.cmd run dry-run:group-posts:2025
node scripts/delete-facebook-comments.mjs --category=group-posts --from=2025-12 --to=2025-01 --by-month --delete --max=1
node scripts/delete-facebook-comments.mjs --category=group-posts --from=2025-12 --to=2025-01 --by-month --delete --max=5
node scripts/delete-facebook-comments.mjs --category=group-posts --from=2025-12 --to=2025-01 --by-month --delete
```

### Verify A Problem Month

```powershell
node scripts/delete-facebook-comments.mjs --from=2025-07 --to=2025-07 --by-month
node scripts/delete-facebook-comments.mjs --category=group-posts --from=2025-04 --to=2025-04 --by-month
```

### Use A Custom Category Key

```powershell
node scripts/delete-facebook-comments.mjs --category-key=GROUPPOSTS --from=2025-12 --to=2025-01 --by-month
```

## Console Output

Dry-run row:

```text
dry 2025. július 15.: 2025. július 15. Mihály Varga ...
```

Delete row:

```text
deleted 2025. december 20.
```

Empty month:

```text
Stopped 2025-11: no visible comments.
Stopped 2025-10: no visible group posts/comments.
```

Normal end of a visible month:

```text
Finished 2025-07: no more visible rows after 3 tries.
```

Summary:

```text
Done. seen=15 deleted=0 mode=dry-run
Done. seen=3 deleted=3 mode=delete
```

## Browser Markers

Dry-run and skip actions add outlines in the visible browser:

```text
Green: dry-run candidate
Blue: newer-than-range skip
Gray: older-than-range skip
Red: delete failed
```

If a row stays unoutlined during dry-run, it was not detected.

## Logs

All log entries are JSONL:

```text
reports/facebook-comment-delete-log.jsonl
```

Common events:

```text
candidate
deleted
delete_failed
skip_non_target
empty_page
scroll
scan_stalled
summary
login_only
start_url_unavailable
```

Example:

```json
{"event":"candidate","scan":"2025-07","dateText":"2025. július 15.","position":"inside","preview":"..."}
```

Do not paste full logs publicly. They can contain private comments, group names, and post text.

## Architecture

Main file:

```text
scripts/delete-facebook-comments.mjs
```

Important functions:

```text
parseArgs
resolveActivityCategory
makeActivityUrl
maybeWaitForLogin
openStartPage
maybeWaitForManualNavigation
findNextCandidate
scanCurrentFeed
deleteCandidate
markCandidate
parseFacebookDate
normalizeCandidateKeyText
isTargetActivity
isCommentActivity
isGroupPostsActivity
saveDebug
```

High-level control flow:

```text
parse args
resolve category and range
open persistent Chromium profile
goto start URL or Facebook home for login
wait for manual checkpoint if needed
open selected Activity Log category
if by-month: scan each month URL
if by-year: scan each year URL
else: scan feed
for each detected candidate:
  parse date
  dedupe
  filter category text
  dry-run mark or delete
write summary
```

## Candidate Detection

Detection is DOM-based because Facebook class names are unstable.

Signals used:

- visible element size and viewport position
- date-like text
- activity row text
- `...` or action menu button
- nearby date headers
- category-specific text patterns
- wrapper/sidebar filters

Wrappers intentionally skipped:

- activity log sidebar/filter chrome
- month filter chips like `Dátum 2025. december`
- section wrappers like `Hozzászólások Összes Eltávolítás`
- section wrappers like `Csoportbejegyzések és -hozzászólások ...`

Group posts can have multiple rows under one date header. The scanner uses row menu buttons and nearest date headers to separate rows.

## Date Parsing

Supported date shapes include:

```text
2025. július 15.
2025. december
2025/12/20
July 15, 2025
15 July 2025
```

Hungarian month names are mapped in `MONTHS`.

## Delete Behavior

Deletion:

1. Locate candidate row by `data-fb-cleaner-id`.
2. Scroll it into view.
3. Open likely action menu.
4. Click delete text.
5. Click confirmation text.
6. Wait between actions.

Delete menu labels include English and Hungarian:

```text
Delete
Move to trash
Move to Recycle bin
Remove
Törlés
Kukába helyezés
Áthelyezés a kukába
Eltávolítás
```

Confirm labels include:

```text
Delete
Move to trash
Move
Confirm
Yes
Törlés
Áthelyezés
Megerősítés
Igen
```

Validated manually:

- Comments deletion via `Törlés` succeeded with `--delete --max=1`.
- Group posts/comments deletion succeeded for several 2025 rows.

## Known Behaviors And Gotchas

Facebook checkpoint:

- The script may print `Facebook approval/checkpoint detected.`
- The user must approve on the other device and press Enter.
- Do not submit credentials repeatedly.

Direct URL rejected:

- Facebook may show "page unavailable".
- The script opens Facebook home and asks for manual navigation.

No visible rows after checkpoint:

- After a checkpoint/session refresh, Facebook may hide rows that were visible earlier.
- Re-run dry-run for the exact month before assuming deletion failed.

Month appears empty:

- If Facebook displays `Nincs megjeleníthető tartalom`, the script stops that month immediately.

Normal no-scroll month:

- Many month-filtered pages fit in one screen.
- `Finished YYYY-MM: no more visible rows after 3 tries.` is normal.

Duplicate rows:

- Comments and group posts previously had parent-wrapper duplicates.
- `normalizeCandidateKeyText` and wrapper filters collapse duplicates while preserving distinct same-date rows.

Scrolling:

- Scrolling is restricted to the center activity area.
- `PageDown` is not used because focus can land on sidebars.

## Troubleshooting

### `seen=0`

Try:

```powershell
npm.cmd run manual
```

Then manually navigate to the selected Activity Log category and press Enter.

### Missed visible row

Run only that month:

```powershell
node scripts/delete-facebook-comments.mjs --from=YYYY-MM --to=YYYY-MM --by-month
```

Look for:

- no green outline on the row
- `skip_non_target` in log
- debug files in `reports/`

If adding a fix, inspect the saved `debug-*.html` and PNG.

### False positive row

Look at the row preview. If it is sidebar/page chrome, add it to:

- `looksLikeLayoutText`
- `looksLikeSectionWrapper`
- category-specific `isTargetActivity` filters

### Delete fails

Check:

- row has `...` menu
- menu text still matches `DELETE_TEXTS`
- confirmation text still matches `CONFIRM_TEXTS`
- Facebook did not open a checkpoint

Use `--keep-open` if needed:

```powershell
node scripts/delete-facebook-comments.mjs --from=2025-12 --to=2025-12 --by-month --delete --max=1 --keep-open
```

## Verification Commands For Agents

Run after script edits:

```powershell
node --check scripts/delete-facebook-comments.mjs
npm.cmd run dry-run -- --help
node -e "JSON.parse(require('fs').readFileSync('package.json','utf8')); console.log('package ok')"
```

Targeted dry-runs:

```powershell
node scripts/delete-facebook-comments.mjs --from=2025-07 --to=2025-07 --by-month
node scripts/delete-facebook-comments.mjs --category=group-posts --from=2025-12 --to=2025-11 --by-month
node scripts/delete-facebook-comments.mjs --category=group-posts --from=2025-04 --to=2025-04 --by-month
```

Do not run real delete in verification unless the user explicitly asks.

## Agent Editing Guidance

When changing detection:

1. Preserve dry-run default.
2. Keep comments and group-posts behavior separate where possible.
3. Prefer adding explicit wrapper filters over broad text matching.
4. Use saved debug HTML/PNG from `reports/` to confirm DOM shape.
5. Keep candidate keys stable enough to dedupe wrappers, but not so broad that distinct same-date rows collapse.
6. Re-run `node --check`.
7. Ask for a dry-run result before any delete.

When changing delete behavior:

1. Confirm exact visible menu/confirm labels with a screenshot.
2. Add labels to `DELETE_TEXTS` and `CONFIRM_TEXTS`.
3. Test with `--delete --max=1`.
4. Only then suggest larger batches.

## Current Validation History

Observed successful dry-run/deletion milestones:

- Comments 2025 month-by-month dry-run found 15 rows after row-splitting fixes.
- Comments `--delete --max=1` successfully deleted one December 2025 row.
- Group posts/comments dry-run fixed wrapper duplicates.
- Group posts/comments deletion deleted July 2025 and April 2025 rows.

Known current uncertainty:

- Facebook may temporarily hide some group-post rows after checkpoint/session refresh.
- Activity Log UI can change without warning.

## Privacy And Handling

This project contains personal Facebook content in local logs and screenshots.

Do not:

- commit `.facebook-profile`
- commit `reports`
- paste full debug HTML/logs outside the local machine
- run `--delete` without a reviewed dry-run
