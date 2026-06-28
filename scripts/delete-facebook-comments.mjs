import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FACEBOOK_HOME_URL = "https://www.facebook.com/";
const DEFAULT_PROFILE_ID = "100000561661002";
const ACTIVITY_CATEGORIES = {
  COMMENTSCLUSTER: {
    key: "COMMENTSCLUSTER",
    slug: "comments",
    label: "comments",
    manualLabel: "Comments"
  },
  GROUPPOSTS: {
    key: "GROUPPOSTS",
    slug: "group-posts",
    label: "group posts/comments",
    manualLabel: "Group posts/comments"
  }
};

const MONTHS = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
  "janu\u00e1r": 1,
  januar: 1,
  febr: 2,
  "febru\u00e1r": 2,
  februar: 2,
  "m\u00e1rc": 3,
  marc: 3,
  "m\u00e1rcius": 3,
  marcius: 3,
  "\u00e1pr": 4,
  "\u00e1prilis": 4,
  aprilis: 4,
  "m\u00e1j": 5,
  maj: 5,
  "m\u00e1jus": 5,
  majus: 5,
  "j\u00fan": 6,
  "j\u00fanius": 6,
  junius: 6,
  "j\u00fal": 7,
  "j\u00falius": 7,
  julius: 7,
  augusztus: 8,
  szept: 9,
  szeptember: 9,
  okt: 10,
  "okt\u00f3ber": 10,
  oktober: 10
};

const MENU_LABELS = [
  "Actions for this post",
  "Action options",
  "Actions",
  "More",
  "Options",
  "Menu",
  "M\u0171veletek",
  "Tov\u00e1bbiak",
  "Be\u00e1ll\u00edt\u00e1sok",
  "Men\u00fc"
];

const DELETE_TEXTS = [
  "Delete",
  "Move to trash",
  "Move to Recycle bin",
  "Remove",
  "T\u00f6rl\u00e9s",
  "Kuk\u00e1ba helyez\u00e9s",
  "\u00c1thelyez\u00e9s a kuk\u00e1ba",
  "Elt\u00e1vol\u00edt\u00e1s"
];

const CONFIRM_TEXTS = [
  "Delete",
  "Move to trash",
  "Move",
  "Confirm",
  "Yes",
  "T\u00f6rl\u00e9s",
  "\u00c1thelyez\u00e9s",
  "Meger\u0151s\u00edt\u00e9s",
  "Igen"
];

const args = parseArgs(process.argv.slice(2));
const category = resolveActivityCategory(args.category ?? args["category-key"]);
const config = {
  from: args.from ?? "2026-04",
  to: args.to ?? "2010-01",
  delete: Boolean(args.delete),
  byYear: Boolean(args["by-year"]),
  byMonth: Boolean(args["by-month"]),
  category,
  filterActivities: !Boolean(
    args["include-non-comments"] || args["include-non-activities"]
  ),
  loginOnly: Boolean(args["login-only"]),
  manual: Boolean(args.manual),
  keepOpen: Boolean(args["keep-open"]),
  headless: Boolean(args.headless),
  max: Number(args.max ?? 0),
  maxScrolls: Number(args["max-scrolls"] ?? 800),
  stallScrolls: Number(args["stall-scrolls"] ?? 80),
  yearMaxScrolls: Number(args["year-max-scrolls"] ?? 500),
  yearStallScrolls: Number(args["year-stall-scrolls"] ?? 12),
  monthMaxScrolls: Number(args["month-max-scrolls"] ?? 30),
  monthStallScrolls: Number(args["month-stall-scrolls"] ?? 3),
  progressEvery: Number(args["progress-every"] ?? 5),
  slowMs: Number(args["slow-ms"] ?? 900),
  loadWaitMs: Number(args["load-wait-ms"] ?? 2200),
  profileDir: path.resolve(ROOT, args["profile-dir"] ?? ".facebook-profile"),
  profileId: args["profile-id"] ?? DEFAULT_PROFILE_ID,
  startUrl:
    args["start-url"] ??
    makeActivityUrl(
      args["profile-id"] ?? DEFAULT_PROFILE_ID,
      category.key
    ),
  logFile: path.resolve(
    ROOT,
    args.log ?? "reports/facebook-comment-delete-log.jsonl"
  )
};

if (args.help) {
  printHelp();
  process.exit(0);
}

const range = makeRange(config.from, config.to);
fs.mkdirSync(path.dirname(config.logFile), { recursive: true });

console.log(
  `${config.delete ? "DELETE" : "DRY-RUN"} ${config.category.label} from ${formatDate(
    range.start
  )} through ${formatDate(range.end)}`
);
console.log(`Log: ${config.logFile}`);

const browser = await chromium.launchPersistentContext(config.profileDir, {
  headless: config.headless,
  slowMo: Math.min(config.slowMs, 500),
  viewport: { width: 1366, height: 900 }
});

const page = browser.pages()[0] ?? (await browser.newPage());
page.setDefaultTimeout(10_000);
await page.goto(config.loginOnly ? FACEBOOK_HOME_URL : config.startUrl, {
  waitUntil: "domcontentloaded"
});
await maybeWaitForLogin(page);

if (config.loginOnly) {
  appendLog("login_only", { url: page.url() });
  console.log("Login session saved in .facebook-profile.");
  if (config.keepOpen) {
    await promptEnter("Browser kept open. Press Enter to close.");
  }
  await browser.close();
  process.exit(0);
}

if (!config.manual) {
  await openStartPage(page);
}

await maybeWaitForManualNavigation(page);

const totals = {
  deleted: 0,
  seen: 0
};
const processedKeys = new Set();

if (config.byMonth) {
  for (const month of listMonthsNewestFirst(range)) {
    const label = `${month.year}-${String(month.month).padStart(2, "0")}`;
    console.log(`month ${label}`);
    appendLog("month_start", month);
    await page.goto(makeActivityUrl(config.profileId, config.category.key, month), {
      waitUntil: "domcontentloaded"
    });
    await page.waitForTimeout(config.loadWaitMs);
    await scanCurrentFeed(page, range, processedKeys, totals, {
      stopOnOlder: false,
      label,
      maxScrolls: config.monthMaxScrolls,
      stallScrolls: config.monthStallScrolls,
      debugOnStall: false
    });
    if (config.max > 0 && totals.deleted >= config.max) break;
  }
} else if (config.byYear) {
  for (const year of listYearsNewestFirst(range)) {
    console.log(`year ${year}`);
    appendLog("year_start", { year });
    await page.goto(makeActivityUrl(config.profileId, config.category.key, { year }), {
      waitUntil: "domcontentloaded"
    });
    await page.waitForTimeout(config.loadWaitMs);
    await scanCurrentFeed(page, range, processedKeys, totals, {
      stopOnOlder: false,
      label: String(year),
      maxScrolls: config.yearMaxScrolls,
      stallScrolls: config.yearStallScrolls
    });
    if (config.max > 0 && totals.deleted >= config.max) break;
  }
} else {
  await scanCurrentFeed(page, range, processedKeys, totals, {
    stopOnOlder: true,
    label: "feed"
  });
}

console.log(
  `Done. seen=${totals.seen} deleted=${totals.deleted} mode=${
    config.delete ? "delete" : "dry-run"
  }`
);
appendLog("summary", {
  seen: totals.seen,
  deleted: totals.deleted,
  mode: config.delete ? "delete" : "dry-run",
  url: page.url()
});
if (totals.seen === 0) {
  await saveDebug(page, "no-candidates");
  console.log(
    `No candidates found. Try --manual, then open Activity Log > ${config.category.manualLabel}.`
  );
}
if (config.keepOpen) {
  await promptEnter("Browser kept open. Press Enter to close.");
}
await browser.close();

function parseArgs(argv) {
  const parsed = {};
  for (const raw of argv) {
    if (raw.startsWith("--no-")) {
      parsed[raw.slice(5)] = false;
    } else if (raw.startsWith("--") && raw.includes("=")) {
      const [key, ...rest] = raw.slice(2).split("=");
      parsed[key] = rest.join("=");
    } else if (raw.startsWith("--")) {
      parsed[raw.slice(2)] = true;
    }
  }
  return parsed;
}

function printHelp() {
  console.log(`Usage:
  node scripts/delete-facebook-comments.mjs [flags]

Flags:
  --from=2026-04       Inclusive newest month
  --to=2010-01         Inclusive oldest month
  --delete             Actually delete. Without this, dry-run only.
  --category=comments  comments or group-posts.
  --category-key=GROUPPOSTS
  --by-year            Visit each year URL from --from through --to.
  --by-month           Visit each month URL from --from through --to.
  --include-non-comments
  --include-non-activities
  --login-only         Log in, save session, then exit.
  --manual             Wait while you navigate to the selected Activity Log category.
  --keep-open          Keep browser open before exit.
  --max=100            Stop after this many deletions. 0 means unlimited.
  --max-scrolls=800    Stop after this many scroll attempts.
  --stall-scrolls=80   Stop after this many no-progress scroll attempts.
  --year-max-scrolls=500
  --year-stall-scrolls=12
  --month-max-scrolls=30
  --month-stall-scrolls=3
  --progress-every=5   Print scan progress every N scroll attempts.
  --slow-ms=1200       Delay between actions.
  --load-wait-ms=2200  Wait after scroll for lazy-loaded rows.
  --profile-id=100000561661002
  --profile-dir=.facebook-profile
  --start-url=https://www.facebook.com/100000561661002/allactivity?activity_history=false&category_key=COMMENTSCLUSTER&manage_mode=false&should_load_landing_page=false
  --headless           Run hidden. Not recommended.
`);
}

function makeActivityUrl(profileId, categoryKey, dateFilter = {}) {
  const url = new URL(`https://www.facebook.com/${profileId}/allactivity`);
  url.searchParams.set("activity_history", "false");
  url.searchParams.set("category_key", categoryKey);
  url.searchParams.set("manage_mode", "false");
  url.searchParams.set("should_load_landing_page", "false");
  if (dateFilter.year) url.searchParams.set("year", String(dateFilter.year));
  if (dateFilter.month) url.searchParams.set("month", String(dateFilter.month));
  return url.toString();
}

function resolveActivityCategory(value = "comments") {
  const raw = String(value ?? "comments").trim();
  const normalized = raw.toUpperCase().replace(/[-\s]+/g, "_");

  if (["COMMENT", "COMMENTS", "COMMENTSCLUSTER", "COMMENTS_CLUSTER"].includes(normalized)) {
    return ACTIVITY_CATEGORIES.COMMENTSCLUSTER;
  }
  if (["GROUPPOSTS", "GROUP_POSTS", "GROUP_POST", "GROUPS"].includes(normalized)) {
    return ACTIVITY_CATEGORIES.GROUPPOSTS;
  }

  return {
    key: raw,
    slug: raw.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "custom",
    label: raw,
    manualLabel: raw,
    custom: true
  };
}

function listMonthsNewestFirst(range) {
  const months = [];
  let year = range.end.getUTCFullYear();
  let month = range.end.getUTCMonth() + 1;
  const startYear = range.start.getUTCFullYear();
  const startMonth = range.start.getUTCMonth() + 1;

  while (year > startYear || (year === startYear && month >= startMonth)) {
    months.push({ year, month });
    month -= 1;
    if (month === 0) {
      year -= 1;
      month = 12;
    }
  }

  return months;
}

function listYearsNewestFirst(range) {
  const years = [];
  for (
    let year = range.end.getUTCFullYear();
    year >= range.start.getUTCFullYear();
    year -= 1
  ) {
    years.push(year);
  }
  return years;
}

function makeRange(fromText, toText) {
  const from = parseMonth(fromText);
  const to = parseMonth(toText);
  if (!from || !to) throw new Error("Use --from/--to as YYYY-MM or YYYY.");

  const start = new Date(Date.UTC(to.year, to.month - 1, 1));
  const end = new Date(Date.UTC(from.year, from.month, 0, 23, 59, 59, 999));
  if (start > end) throw new Error("--to must be older than --from.");
  return { start, end };
}

function parseMonth(value) {
  const match = String(value).match(/^(\d{4})(?:[-/.](\d{1,2}))?$/);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2] ?? 1)
  };
}

async function maybeWaitForLogin(page) {
  const authState = await getAuthState(page);
  if (authState === "ready") return;

  console.log(
    authState === "checkpoint"
      ? "Facebook approval/checkpoint detected."
      : "Facebook login detected."
  );
  console.log("Finish login in the browser and approve it on your other device.");
  console.log("Do not submit credentials repeatedly; wait for Facebook to finish.");
  await promptEnter("When Facebook is fully logged in, press Enter here.");
  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForTimeout(config.slowMs);

  if (await hasLoginInput(page)) {
    await saveDebug(page, "login-form-still-visible");
    throw new Error("Login form still visible. Finish login, then rerun.");
  }

  console.log("Continuing with current Facebook session.");
}

async function maybeWaitForManualNavigation(page) {
  if (!config.manual) return;

  await recoverUnavailablePage(page);
  console.log(
    `Open Activity Log > Your activity across Facebook > ${config.category.manualLabel}.`
  );
  await promptEnter(`When the ${config.category.label} list is visible, press Enter here.`);
  await page.waitForTimeout(config.slowMs);
}

async function openStartPage(page) {
  await page.goto(config.startUrl, { waitUntil: "domcontentloaded" });
  if (!(await isUnavailablePage(page))) return;

  appendLog("start_url_unavailable", { url: page.url() });
  await saveDebug(page, "start-url-unavailable");
  console.log("Facebook rejected the direct Activity Log URL.");
  config.manual = true;
  await recoverUnavailablePage(page);
}

async function recoverUnavailablePage(page) {
  if (!(await isUnavailablePage(page))) return;

  console.log("Current Facebook page is unavailable. Opening Facebook home.");
  await page.goto(FACEBOOK_HOME_URL, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(config.slowMs);
}

async function isUnavailablePage(page) {
  const bodyText = await page
    .locator("body")
    .innerText({ timeout: 2000 })
    .catch(() => "");
  return /this page isn't available|page isn't available|this content isn't available|ez az oldal jelenleg nem|oldal jelenleg nem/i.test(
    bodyText
  );
}

async function getAuthState(page) {
  if (await hasLoginInput(page)) return "login";

  const url = page.url();
  if (/checkpoint|two_factor|login|confirmemail|recover/i.test(url)) {
    return "checkpoint";
  }

  const bodyText = await page
    .locator("body")
    .innerText({ timeout: 2000 })
    .catch(() => "");
  if (
    /approve|approval|check your notifications|another device|two-factor|two factor|authentication|security check|checkpoint|j\u00f3v\u00e1hagy|\u00e9rtes\u00edt\u00e9s|m\u00e1sik eszk\u00f6z|biztons\u00e1gi ellen\u0151rz\u00e9s/i.test(
      bodyText
    )
  ) {
    return "checkpoint";
  }

  return "ready";
}

async function hasLoginInput(page) {
  return page
    .locator('input[name="email"], input[name="pass"], input[type="password"]')
    .first()
    .isVisible()
    .catch(() => false);
}

async function promptEnter(message) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  await rl.question(`${message}\n`);
  rl.close();
}

async function findNextCandidate(page, range, processedKeys) {
  const rawCandidates = await page.evaluate(() => {
    const isVisible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return (
        rect.width > 80 &&
        rect.height > 35 &&
        rect.bottom > 0 &&
        rect.top < window.innerHeight &&
        style.visibility !== "hidden" &&
        style.display !== "none"
      );
    };

    const getText = (el) =>
      (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
    const looksLikeLayoutText = (text) =>
      /Tev\u00e9kenys\u00e9gnapl\u00f3|Kezd\u0151lap|Sz\u0171r\u0151k|D\u00e1tum|Emberek|A tev\u00e9kenys\u00e9geid a Facebookon|Facebookon v\u00e9gzett tev\u00e9kenys\u00e9ged/i.test(
        text
      ) && text.length > 180;
    const looksLikeSectionWrapper = (text) =>
      /^(Hozz\u00e1sz\u00f3l\u00e1sok|Csoportbejegyz\u00e9sek \u00e9s -hozz\u00e1sz\u00f3l\u00e1sok|Group posts and comments)\b/i.test(
        text
      );

    const dateish = /(\b20\d{2}\b|\b\d{1,2}[./-]\d{1,2}\b|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|j[a\u00e1]n|febr|m[a\u00e1]rc|[a\u00e1]pr|m[a\u00e1]j|j[u\u00fa]n|j[u\u00fa]l|szept|okt)/i;
    const actionPattern = /action|more|option|menu|m\u0171velet|tov\u00e1bbi|be\u00e1ll\u00edt\u00e1s|men\u00fc|^\s*\u22ef\s*$|^\s*\u2026\s*$/i;
    const rowish = /Mih\u00e1ly|Varga|bejegyz\u00e9st|k\u00f6zz\u00e9|hozz\u00e1sz\u00f3lt|hozz\u00e1sz\u00f3l\u00e1s|v\u00e1laszolt|csoport|group|posted|commented|replied/i;
    const getActionControls = (el) =>
      Array.from(el.querySelectorAll('[role="button"], button, [aria-label]')).filter(
        (button) => {
          const label = `${button.getAttribute("aria-label") || ""} ${getText(button)}`;
          return actionPattern.test(label);
        }
      );
    const getDateHeaderText = (el) => {
      let current = el;
      for (let depth = 0; current && depth < 8; depth += 1) {
        const header = Array.from(current.querySelectorAll("h1, h2, h3"))
          .map(getText)
          .find((value) => dateish.test(value));
        if (header) return header;
        current = current.parentElement;
      }
      return "";
    };
    const nodes = Array.from(
      document.querySelectorAll(
        [
          '[role="article"]',
          '[role="listitem"]',
          '[role="row"]',
          '[aria-posinset]',
          'div'
        ].join(", ")
      )
    );
    const cards = [];
    let nextId = Number(document.body.dataset.fbCleanerNextId || "1") || 1;
    const addCard = (el, text, snippets = [], source = "dom") => {
      if (cards.some((card) => card.element === el)) return;

      if (!el.dataset.fbCleanerId) {
        el.dataset.fbCleanerId = String(nextId);
        nextId += 1;
      }

      const actionControlCount = getActionControls(el).length;
      const dateHeaderCount = Array.from(el.querySelectorAll("h1, h2, h3")).filter(
        (node) => dateish.test(getText(node))
      ).length;

      cards.push({
        element: el,
        id: el.dataset.fbCleanerId,
        hasActionControl: actionControlCount > 0,
        actionControlCount,
        isSpecificActivityRow:
          actionControlCount === 1 && (dateHeaderCount === 1 || source === "menu"),
        text,
        snippets,
        top: el.getBoundingClientRect().top,
        area: el.getBoundingClientRect().width * el.getBoundingClientRect().height,
        source
      });
    };

    for (const menuButton of Array.from(
      document.querySelectorAll('[role="button"], button, [aria-label]')
    )) {
      const label = `${menuButton.getAttribute("aria-label") || ""} ${getText(
        menuButton
      )}`;
      if (!actionPattern.test(label)) continue;

      let current = menuButton;
      for (let depth = 0; current && depth < 9; depth += 1) {
        if (!isVisible(current)) {
          current = current.parentElement;
          continue;
        }

        const rect = current.getBoundingClientRect();
        const text = getText(current);
        const dateHeader = getDateHeaderText(current);
        if (
          rect.left >= 340 &&
          text.length >= 35 &&
          text.length <= 1800 &&
          rowish.test(text) &&
          !looksLikeLayoutText(text) &&
          !looksLikeSectionWrapper(text) &&
          getActionControls(current).length === 1 &&
          (dateish.test(text) || dateHeader)
        ) {
          const fullText = dateish.test(text) ? text : `${dateHeader} ${text}`;
          if (!cards.some((card) => card.element === current)) {
            addCard(current, fullText, dateHeader ? [dateHeader] : [], "menu");
          }
          break;
        }
        current = current.parentElement;
      }
    }

    for (const el of nodes) {
      if (!isVisible(el)) continue;

      const text = getText(el);
      if (text.length < 20 || text.length > 2500) continue;
      if (!dateish.test(text)) continue;
      if (looksLikeLayoutText(text)) continue;
      if (looksLikeSectionWrapper(text)) continue;

      const snippets = Array.from(
        el.querySelectorAll("a, abbr, time, span, strong")
      )
        .map((node) =>
          [
            node.getAttribute("aria-label"),
            node.getAttribute("title"),
            getText(node)
          ]
            .filter(Boolean)
            .join(" ")
        )
        .filter((value) => dateish.test(value))
        .slice(0, 12);
      addCard(el, text, snippets);
    }

    document.body.dataset.fbCleanerNextId = String(nextId);
    return cards
      .filter(
        (card) =>
          !cards.some(
            (other) =>
              other !== card &&
              card.element.contains(other.element) &&
              other.text.length < card.text.length &&
              other.area < card.area &&
              !card.isSpecificActivityRow &&
              (!card.hasActionControl || other.hasActionControl)
          )
      )
      .sort((a, b) => a.top - b.top)
      .map(({ id, hasActionControl, text, snippets }) => ({
        id,
        hasActionControl,
        text,
        snippets
      }));
  });

  for (const raw of rawCandidates) {
    const parsed = parseFacebookDate([...raw.snippets, raw.text].join("\n"));
    if (!parsed) {
      continue;
    }

    const key = makeCandidateKey(parsed.source, raw.text);
    if (processedKeys.has(key)) continue;
    if (config.filterActivities && !isTargetActivity(raw.text)) {
      processedKeys.add(key);
      appendLog("skip_non_target", {
        dateText: parsed.source,
        preview: raw.text.slice(0, 180)
      });
      continue;
    }

    const position =
      parsed.date < range.start
        ? "older"
        : parsed.date > range.end
          ? "newer"
          : "inside";

    return {
      id: raw.id,
      key,
      date: parsed.date.toISOString(),
      dateText: parsed.source,
      hasActionControl: raw.hasActionControl,
      position,
      preview: raw.text.slice(0, 180)
    };
  }

  return null;
}

async function scanCurrentFeed(page, range, processedKeys, totals, options) {
  let olderThanRange = 0;
  let unchangedScrolls = 0;
  let scrollMoves = 0;
  let matchedRows = 0;
  let lastScrollState = "";
  const maxScrolls = options.maxScrolls ?? config.maxScrolls;
  const stallScrolls = options.stallScrolls ?? config.stallScrolls;

  while (true) {
    const candidate = await findNextCandidate(page, range, processedKeys);

    if (candidate) {
      matchedRows += 1;
      totals.seen += 1;
      processedKeys.add(candidate.key);
      appendLog("candidate", { scan: options.label, ...candidate });

      if (candidate.position === "older") {
        olderThanRange += 1;
        console.log(`old skip ${candidate.dateText}`);
        await markCandidate(page, candidate.id, "old");
      } else if (candidate.position === "newer") {
        olderThanRange = 0;
        console.log(`new skip ${candidate.dateText}`);
        await markCandidate(page, candidate.id, "new");
      } else if (!config.delete) {
        olderThanRange = 0;
        console.log(`dry ${candidate.dateText}: ${candidate.preview}`);
        await markCandidate(page, candidate.id, "dry");
      } else {
        olderThanRange = 0;
        const ok = await deleteCandidate(page, candidate.id);
        appendLog(ok ? "deleted" : "delete_failed", candidate);
        console.log(`${ok ? "deleted" : "failed"} ${candidate.dateText}`);
        if (ok) totals.deleted += 1;
        else await markCandidate(page, candidate.id, "failed");
        await page.waitForTimeout(config.slowMs);
      }

      if (config.max > 0 && totals.deleted >= config.max) return;
      if (options.stopOnOlder && olderThanRange >= 12) {
        console.log(`Reached older ${config.category.label} than requested range.`);
        return;
      }
      continue;
    }

    if (await hasNoVisibleActivity(page)) {
      console.log(`Stopped ${options.label}: no visible ${config.category.label}.`);
      appendLog("empty_page", { scan: options.label, url: page.url() });
      return;
    }

    const scrollState = await getScrollState(page);
    if (scrollState === lastScrollState) unchangedScrolls += 1;
    else unchangedScrolls = 0;
    lastScrollState = scrollState;

    if (unchangedScrolls >= stallScrolls) {
      const message =
        matchedRows > 0
          ? `Finished ${options.label}: no more visible rows after ${unchangedScrolls} tries.`
          : `Stopped ${options.label}: no scroll progress after ${unchangedScrolls} tries.`;
      console.log(message);
      appendLog("scan_stalled", {
        scan: options.label,
        matchedRows,
        unchangedScrolls
      });
      if (options.debugOnStall !== false) {
        await saveDebug(page, `scroll-stalled-${options.label}`);
      }
      return;
    }
    if (scrollMoves >= maxScrolls) {
      console.log(`Stopped ${options.label}: max scrolls reached (${maxScrolls}).`);
      return;
    }
    scrollMoves += 1;
    const scrollResult = await scrollActivityPage(page, options.label, scrollMoves);
    if (scrollMoves % config.progressEvery === 0 || scrollResult.moved === 0) {
      console.log(
        `scan ${options.label}: scroll=${scrollMoves} moved=${scrollResult.moved} stall=${unchangedScrolls}`
      );
    }
    await page.waitForTimeout(config.loadWaitMs);
  }
}

async function hasNoVisibleActivity(page) {
  return page
    .evaluate(() => {
      const text = (document.body.innerText || "").replace(/\s+/g, " ");
      return /Nincs megjelen(?:\u00ed|i)thet\u0151 tartalom|No content to show|No activity to show|There(?:'|\u2019)s nothing to show/i.test(
        text
      );
    })
    .catch(() => false);
}

async function getScrollState(page) {
  return page.evaluate(() => {
    const isActivityArea = (el) => {
      const rect = el.getBoundingClientRect();
      return (
        rect.width > 200 &&
        rect.height > 120 &&
        rect.bottom > 0 &&
        rect.top < innerHeight &&
        rect.left >= 340 &&
        rect.left <= innerWidth * 0.75
      );
    };
    const doc = document.scrollingElement || document.documentElement;
    return [
      `doc:${Math.round(doc.scrollTop)}:${doc.scrollHeight}:${doc.clientHeight}`,
      ...Array.from(document.querySelectorAll("*"))
      .filter((el) => {
        return (
          isActivityArea(el) &&
          el.scrollHeight > el.clientHeight + 20
        );
      })
      .slice(0, 30)
      .map((el) => `${Math.round(el.scrollTop)}:${el.scrollHeight}:${el.clientHeight}`)
    ].join("|");
  });
}

async function scrollActivityPage(page, label, scrollMoves) {
  const result = await page.evaluate(() => {
    const isActivityArea = (el) => {
      const rect = el.getBoundingClientRect();
      return (
        rect.width > 200 &&
        rect.height > 120 &&
        rect.bottom > 0 &&
        rect.top < innerHeight &&
        rect.left >= 340 &&
        rect.left <= innerWidth * 0.75
      );
    };
    const scrollables = Array.from(document.querySelectorAll("*"))
      .filter((el) => {
        const style = getComputedStyle(el);
        return (
          isActivityArea(el) &&
          el.scrollHeight > el.clientHeight + 20 &&
          /(auto|scroll|overlay)/.test(style.overflowY)
        );
      })
      .sort((a, b) => b.scrollHeight - b.clientHeight - (a.scrollHeight - a.clientHeight));

    let moved = 0;
    for (const target of scrollables.slice(0, 8)) {
      const before = target.scrollTop;
      target.scrollTop = Math.min(
        target.scrollHeight,
        target.scrollTop + Math.round(target.clientHeight * 0.9)
      );
      if (target.scrollTop !== before) moved += 1;
    }

    const doc = document.scrollingElement || document.documentElement;
    const beforeDoc = doc.scrollTop;
    doc.scrollTop = Math.min(doc.scrollHeight, doc.scrollTop + Math.round(innerHeight * 0.9));
    if (doc.scrollTop !== beforeDoc) moved += 1;

    window.scrollBy(0, Math.round(innerHeight * 0.9));
    return {
      moved,
      scrollables: scrollables.length,
      wheelX: Math.min(Math.max(Math.round(innerWidth * 0.65), 430), innerWidth - 120),
      wheelY: Math.min(Math.max(Math.round(innerHeight * 0.55), 260), innerHeight - 120)
    };
  });
  await page.mouse.move(result.wheelX, result.wheelY).catch(() => {});
  await page.mouse.wheel(0, 1800).catch(() => {});
  appendLog("scroll", { scan: label, scrollMoves, ...result });
  return result;
}

function parseFacebookDate(text) {
  const normalized = text.normalize("NFC").replace(/\s+/g, " ").trim();
  const currentYear = new Date().getFullYear();

  const numeric = normalized.match(
    /\b(20\d{2})[./-]\s*(\d{1,2})[./-]\s*(\d{1,2})\b/
  );
  if (numeric) {
    return parsedDate(
      numeric[0],
      Number(numeric[1]),
      Number(numeric[2]),
      Number(numeric[3])
    );
  }

  const hungarian = normalized.match(
    /\b(20\d{2})\.\s*([A-Za-z\u00c0-\u017f.]+)\s+(\d{1,2})\.?/i
  );
  if (hungarian) {
    const month = monthNumber(hungarian[2]);
    if (month) {
      return parsedDate(
        hungarian[0],
        Number(hungarian[1]),
        month,
        Number(hungarian[3])
      );
    }
  }

  const hungarianMonth = normalized.match(
    /\b(20\d{2})\.\s*([A-Za-z\u00c0-\u017f.]+)\b/i
  );
  if (hungarianMonth) {
    const month = monthNumber(hungarianMonth[2]);
    if (month) {
      return parsedDate(hungarianMonth[0], Number(hungarianMonth[1]), month, 1);
    }
  }

  const english = normalized.match(
    /\b([A-Za-z\u00c0-\u017f.]+)\s+(\d{1,2})(?:,\s*(20\d{2}))?/i
  );
  if (english) {
    const month = monthNumber(english[1]);
    if (month) {
      return parsedDate(
        english[0],
        Number(english[3] ?? currentYear),
        month,
        Number(english[2])
      );
    }
  }

  const englishMonth = normalized.match(
    /\b([A-Za-z\u00c0-\u017f.]+)\s+(20\d{2})\b/i
  );
  if (englishMonth) {
    const month = monthNumber(englishMonth[1]);
    if (month) {
      return parsedDate(englishMonth[0], Number(englishMonth[2]), month, 1);
    }
  }

  const dayMonthYear = normalized.match(
    /\b(\d{1,2})\s+([A-Za-z\u00c0-\u017f.]+)\s+(20\d{2})\b/i
  );
  if (dayMonthYear) {
    const month = monthNumber(dayMonthYear[2]);
    if (month) {
      return parsedDate(
        dayMonthYear[0],
        Number(dayMonthYear[3]),
        month,
        Number(dayMonthYear[1])
      );
    }
  }

  return null;
}

function monthNumber(value) {
  return MONTHS[value.toLowerCase().replace(/\.$/, "")];
}

function makeCandidateKey(dateText, text) {
  return `${dateText}|${normalizeCandidateKeyText(dateText, text).slice(0, 500)}`;
}

function normalizeCandidateKeyText(dateText, text) {
  let normalized = text.replace(/\s+/g, " ").trim();
  normalized = normalized.replace(
    /^(Hozz\u00e1sz\u00f3l\u00e1sok|Csoportbejegyz\u00e9sek \u00e9s -hozz\u00e1sz\u00f3l\u00e1sok|Group posts and comments)\s+/i,
    ""
  );

  const datePattern = escapeRegExp(dateText).replace(/\\\.$/, "\\.?");
  normalized = normalized.replace(new RegExp(`^${datePattern}\\s*`, "i"), "");
  normalized = normalized.replace(
    /^\d{4}\.\s*[A-Za-z\u00c0-\u017f.]+\s+\d{1,2}\.?\s*/i,
    ""
  );

  return normalized;
}

function isTargetActivity(text) {
  if (config.category.key === "COMMENTSCLUSTER") return isCommentActivity(text);
  if (config.category.key === "GROUPPOSTS") return isGroupPostsActivity(text);
  return true;
}

function isCommentActivity(text) {
  return /hozz\u00e1sz\u00f3lt|hozz\u00e1sz\u00f3l\u00e1s\u00e1ra|v\u00e1laszolt|komment|commented|replied/i.test(
    text
  );
}

function isGroupPostsActivity(text) {
  return /csoport|group|bejegyz\u00e9st tett k\u00f6zz\u00e9|k\u00f6zz\u00e9tett|posztolt|hozz\u00e1sz\u00f3lt|hozz\u00e1sz\u00f3l\u00e1s\u00e1ra|v\u00e1laszolt|posted|commented|replied/i.test(
    text
  );
}

function parsedDate(source, year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return { source, date };
}

async function deleteCandidate(page, id) {
  const card = page.locator(`[data-fb-cleaner-id="${cssEscape(id)}"]`).first();
  await card.scrollIntoViewIfNeeded();

  let opened = await clickFirstVisibleIn(
    card,
    MENU_LABELS.map((label) => `[aria-label*="${escapeAttr(label)}" i]`)
  );
  if (!opened) opened = await clickLikelyMenuButton(card);
  if (!opened) return false;

  await page.waitForTimeout(config.slowMs);

  const deleteClicked = await clickByText(page, DELETE_TEXTS);
  if (!deleteClicked) {
    await page.keyboard.press("Escape").catch(() => {});
    return false;
  }

  await page.waitForTimeout(config.slowMs);
  await clickByText(page, CONFIRM_TEXTS);
  await page.waitForTimeout(config.slowMs);
  return true;
}

async function clickLikelyMenuButton(card) {
  const buttons = card.locator('[role="button"], button');
  const count = await buttons.count().catch(() => 0);
  const candidates = [];

  for (let index = 0; index < count; index += 1) {
    const item = buttons.nth(index);
    if (!(await item.isVisible().catch(() => false))) continue;

    const info = await item
      .evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const text = (el.innerText || el.textContent || "")
          .replace(/\s+/g, " ")
          .trim();
        const aria = el.getAttribute("aria-label") || "";
        return {
          width: rect.width,
          height: rect.height,
          left: rect.left,
          top: rect.top,
          text,
          aria,
          hasPopup: el.getAttribute("aria-haspopup") === "menu"
        };
      })
      .catch(() => null);
    if (!info) continue;
    if (info.text.length > 30) continue;

    const label = `${info.aria} ${info.text}`;
    const labelScore = /action|more|option|menu|m\u0171velet|tov\u00e1bbi|be\u00e1ll\u00edt\u00e1s|men\u00fc|\u22ef|\u2026/i.test(
      label
    )
      ? 100
      : 0;
    const sizeScore = info.width <= 72 && info.height <= 72 ? 20 : 0;
    const popupScore = info.hasPopup ? 30 : 0;
    const rightScore = Math.max(0, Math.round(info.left / 100));
    candidates.push({
      index,
      score: labelScore + sizeScore + popupScore + rightScore - info.top / 1000
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  for (const candidate of candidates.slice(0, 5)) {
    const clicked = await buttons
      .nth(candidate.index)
      .click({ timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (clicked) return true;
  }

  return false;
}

async function clickFirstVisibleIn(locator, selectors) {
  for (const selector of selectors) {
    const matches = locator.locator(selector);
    const count = await matches.count().catch(() => 0);
    for (let index = 0; index < count; index += 1) {
      const item = matches.nth(index);
      if (await item.isVisible().catch(() => false)) {
        const clicked = await item
          .click({ timeout: 3000 })
          .then(() => true)
          .catch(() => false);
        if (clicked) return true;
      }
    }
  }
  return false;
}

async function clickByText(page, texts) {
  for (const text of texts) {
    const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const locator = page
      .locator('[role="menuitem"], [role="button"], button, span, div')
      .filter({ hasText: new RegExp(`^\\s*${escaped}\\s*$`, "i") });
    const count = await locator.count().catch(() => 0);
    for (let index = 0; index < count; index += 1) {
      const item = locator.nth(index);
      if (await item.isVisible().catch(() => false)) {
        const clicked = await item
          .click({ timeout: 3000 })
          .then(() => true)
          .catch(() => false);
        if (clicked) return true;
      }
    }
  }
  return false;
}

async function markCandidate(page, id, status) {
  await page
    .locator(`[data-fb-cleaner-id="${cssEscape(id)}"]`)
    .first()
    .evaluate((el, value) => {
      const colors = {
        dry: "#00a884",
        new: "#1877f2",
        old: "#9aa0a6",
        failed: "#e41e3f"
      };
      el.dataset.fbCleanerSeen = value;
      el.style.outline = `3px solid ${colors[value] || "#00a884"}`;
      el.style.outlineOffset = "2px";
      el.style.boxShadow = `0 0 0 4px ${colors[value] || "#00a884"}33`;
      el.style.borderRadius = "8px";
    }, status)
    .catch(() => {});
}

function appendLog(event, data) {
  fs.appendFileSync(
    config.logFile,
    `${JSON.stringify({ event, at: new Date().toISOString(), ...data })}\n`
  );
}

async function saveDebug(page, reason) {
  const safeReason = reason.replace(/[^a-z0-9-]/gi, "-").toLowerCase();
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const htmlFile = path.resolve(ROOT, "reports", `debug-${safeReason}-${stamp}.html`);
  const pngFile = path.resolve(ROOT, "reports", `debug-${safeReason}-${stamp}.png`);
  await page.screenshot({ path: pngFile, fullPage: true }).catch(() => {});
  fs.writeFileSync(htmlFile, await page.content());
  console.log(`Debug HTML: ${htmlFile}`);
  console.log(`Debug PNG: ${pngFile}`);
  console.log(`Current URL: ${page.url()}`);
  console.log(`Title: ${await page.title().catch(() => "")}`);
}

function formatDate(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function escapeAttr(value) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function cssEscape(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}
