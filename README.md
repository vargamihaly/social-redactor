# Facebook comment cleaner

Playwright script to delete your own Facebook comments from `2026-04` back to `2010-01`.

It runs headed, reuses a local browser profile, and defaults to dry-run. Do not use it to bypass captchas, rate limits, or account checks.

Full LLM/agent-friendly docs: [APP_DOCUMENTATION.md](APP_DOCUMENTATION.md).

## Setup

```powershell
npm.cmd install
npm.cmd run install:browsers
```

## Dry-run first

If Facebook asks you to approve the login on another device, save a session first:

```powershell
npm.cmd run login
```

Log in once, approve it on your other device, wait until Facebook is fully loaded, then press Enter in the terminal. After Enter, the script trusts the current session unless the login form is still visible. The session is saved in `.facebook-profile`.

```powershell
npm.cmd run dry-run
```

Safer deep scan, month by month:

```powershell
npm.cmd run dry-run:2025
npm.cmd run dry-run:group-posts:2025
npm.cmd run dry-run:years
npm.cmd run dry-run:months
```

The script opens Facebook Activity Log comments and scrolls through visible comment activity. It writes candidates to:

```text
reports/facebook-comment-delete-log.jsonl
```

## Delete

After reviewing dry-run output:

```powershell
npm.cmd run delete
```

Useful flags:

```powershell
node scripts/delete-facebook-comments.mjs --from=2026-04 --to=2010-01 --max=100 --slow-ms=1200 --delete
node scripts/delete-facebook-comments.mjs --by-year
node scripts/delete-facebook-comments.mjs --by-month
node scripts/delete-facebook-comments.mjs --category=group-posts --from=2025-12 --to=2025-01 --by-month
node scripts/delete-facebook-comments.mjs --category-key=GROUPPOSTS --by-month
node scripts/delete-facebook-comments.mjs --max-scrolls=1200 --stall-scrolls=160 --load-wait-ms=3000
node scripts/delete-facebook-comments.mjs --profile-id=100000561661002
npm.cmd run manual
node scripts/delete-facebook-comments.mjs --login-only --keep-open
node scripts/delete-facebook-comments.mjs --start-url="https://www.facebook.com/100000561661002/allactivity?activity_history=false&category_key=COMMENTSCLUSTER&manage_mode=false&should_load_landing_page=false" --delete
```

## Notes

- Default range is inclusive: `2010-01-01` through `2026-04-30`.
- Default mode is dry-run. It only deletes with `--delete`.
- Default category is comments. Use `--category=group-posts` for `GROUPPOSTS`.
- `--by-year` visits Facebook's year-filtered URLs.
- `--by-month` visits Facebook's month-filtered URLs using `year` and `month`.
- By default, non-comment activity is skipped. Use `--include-non-comments` only for debugging.
- For group posts, default filtering keeps likely group post/comment rows and skips filter/sidebar rows.
- Layout/sidebar text is skipped when it looks like Facebook chrome, not an activity row.
- `--max-scrolls` controls how far the dry-run/delete pass scrolls. Increase it if it stops before 2010.
- `--stall-scrolls` controls how many no-progress scroll attempts happen before stopping.
- `--load-wait-ms` controls how long to wait after scrolling for Facebook lazy-loading.
- Default comments URL is `https://www.facebook.com/100000561661002/allactivity?activity_history=false&category_key=COMMENTSCLUSTER&manage_mode=false&should_load_landing_page=false`.
- Facebook may reject other Activity Log URLs. If you see `This page is not available`, the script opens Facebook home and asks you to navigate manually.
- If Facebook sends approval notifications, run `npm.cmd run login` first and approve once. The script waits for Enter and will not keep retrying credentials.
- If dry-run says `seen=0`, run `npm.cmd run manual`, navigate to Activity Log > Comments in the open browser, then press Enter in the terminal.
- Zero-match runs save debug files under `reports/`.
- Facebook UI changes often. If the script cannot find the delete menu, use `--manual`.
- Facebook may use localized labels. English and Hungarian delete/action labels are included.
