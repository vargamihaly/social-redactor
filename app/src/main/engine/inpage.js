/*
 * In-page automation engine for the Facebook Activity Log.
 *
 * This file is injected verbatim into the embedded Facebook BrowserView via
 * webContents.executeJavaScript (imported as a raw string by the orchestrator).
 * It must be self-contained: no imports, no bundler features. It attaches a
 * single object `window.__fbCleaner` exposing the methods the orchestrator calls.
 *
 * Ported from scripts/delete-facebook-comments.mjs (findNextCandidate,
 * parseFacebookDate, isTargetActivity, scroll + delete helpers, label lists).
 * `node --check` validates this file's syntax.
 */
(() => {
  if (window.__fbCleaner && window.__fbCleaner.__installed) return;

  const MONTHS = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9,
    sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
    dec: 12, december: 12,
    "január": 1, januar: 1, febr: 2, "február": 2, februar: 2,
    "márc": 3, marc: 3, "március": 3, marcius: 3, "ápr": 4,
    "április": 4, aprilis: 4, "máj": 5, maj: 5, "május": 5,
    majus: 5, "jún": 6, "június": 6, junius: 6, "júl": 7,
    "július": 7, julius: 7, augusztus: 8, szept: 9, szeptember: 9,
    okt: 10, "október": 10, oktober: 10
  };

  const MENU_LABELS = [
    "Actions for this post", "Action options", "Actions", "More", "Options",
    "Menu", "Műveletek", "Továbbiak", "Beállítások", "Menü"
  ];
  const DELETE_TEXTS = [
    "Delete", "Move to trash", "Move to Recycle bin", "Remove",
    "Törlés", "Kukába helyezés", "Áthelyezés a kukába", "Eltávolítás"
  ];
  const CONFIRM_TEXTS = [
    "Delete", "Move to trash", "Move", "Confirm", "Yes",
    "Törlés", "Áthelyezés", "Megerősítés", "Igen"
  ];

  // ---- shared state -------------------------------------------------------
  const state = {
    rangeStartMs: 0,
    rangeEndMs: 0,
    categoryKey: "COMMENTSCLUSTER",
    filterActivities: true,
    keywords: [],
    processedKeys: new Set(),
    nextId: 1
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---- date parsing (ported) ---------------------------------------------
  function monthNumber(value) {
    return MONTHS[value.toLowerCase().replace(/\.$/, "")];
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

  function parseFacebookDate(text) {
    const normalized = text.normalize("NFC").replace(/\s+/g, " ").trim();
    const currentYear = new Date().getFullYear();

    const numeric = normalized.match(/\b(20\d{2})[./-]\s*(\d{1,2})[./-]\s*(\d{1,2})\b/);
    if (numeric) {
      return parsedDate(numeric[0], +numeric[1], +numeric[2], +numeric[3]);
    }
    const hungarian = normalized.match(/\b(20\d{2})\.\s*([A-Za-zÀ-ſ.]+)\s+(\d{1,2})\.?/i);
    if (hungarian) {
      const month = monthNumber(hungarian[2]);
      if (month) return parsedDate(hungarian[0], +hungarian[1], month, +hungarian[3]);
    }
    const hungarianMonth = normalized.match(/\b(20\d{2})\.\s*([A-Za-zÀ-ſ.]+)\b/i);
    if (hungarianMonth) {
      const month = monthNumber(hungarianMonth[2]);
      if (month) return parsedDate(hungarianMonth[0], +hungarianMonth[1], month, 1);
    }
    const english = normalized.match(/\b([A-Za-zÀ-ſ.]+)\s+(\d{1,2})(?:,\s*(20\d{2}))?/i);
    if (english) {
      const month = monthNumber(english[1]);
      if (month) return parsedDate(english[0], +(english[3] ?? currentYear), month, +english[2]);
    }
    const englishMonth = normalized.match(/\b([A-Za-zÀ-ſ.]+)\s+(20\d{2})\b/i);
    if (englishMonth) {
      const month = monthNumber(englishMonth[1]);
      if (month) return parsedDate(englishMonth[0], +englishMonth[2], month, 1);
    }
    const dmy = normalized.match(/\b(\d{1,2})\s+([A-Za-zÀ-ſ.]+)\s+(20\d{2})\b/i);
    if (dmy) {
      const month = monthNumber(dmy[2]);
      if (month) return parsedDate(dmy[0], +dmy[3], month, +dmy[1]);
    }
    return null;
  }

  // ---- category + keyword filters (ported) -------------------------------
  function isCommentActivity(text) {
    return /hozzászólt|hozzászólására|válaszolt|komment|commented|replied/i.test(text);
  }
  function isGroupPostsActivity(text) {
    return /csoport|group|bejegyzést tett közzé|közzétett|posztolt|hozzászólt|hozzászólására|válaszolt|posted|commented|replied/i.test(text);
  }
  function isPostActivity(text) {
    // Timeline posts. Discovery task may refine this against the real Posts cluster.
    return /bejegyzést tett közzé|közzétett|posztolt|megosztott|frissítette|posted|shared|updated (?:his|her|their) (?:status|profile)|added a new photo|status/i.test(text);
  }
  function isTargetActivity(text) {
    if (state.categoryKey === "COMMENTSCLUSTER") return isCommentActivity(text);
    if (state.categoryKey === "GROUPPOSTS") return isGroupPostsActivity(text);
    if (state.categoryKey === "POSTSCLUSTER") return isPostActivity(text);
    return true;
  }
  function matchesKeywords(text) {
    if (!state.keywords.length) return true;
    const hay = text.normalize("NFC").toLowerCase();
    return state.keywords.some((kw) => hay.includes(kw.normalize("NFC").toLowerCase()));
  }

  // ---- candidate key (ported) --------------------------------------------
  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  function normalizeCandidateKeyText(dateText, text) {
    let normalized = text.replace(/\s+/g, " ").trim();
    normalized = normalized.replace(
      /^(Hozzászólások|Csoportbejegyzések és -hozzászólások|Group posts and comments)\s+/i,
      ""
    );
    const datePattern = escapeRegExp(dateText).replace(/\\\.$/, "\\.?");
    normalized = normalized.replace(new RegExp("^" + datePattern + "\\s*", "i"), "");
    normalized = normalized.replace(/^\d{4}\.\s*[A-Za-zÀ-ſ.]+\s+\d{1,2}\.?\s*/i, "");
    return normalized;
  }
  function makeCandidateKey(dateText, text) {
    return dateText + "|" + normalizeCandidateKeyText(dateText, text).slice(0, 500);
  }

  // ---- DOM scan (ported from findNextCandidate's page.evaluate body) ------
  function collectCards() {
    const isVisible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return (
        rect.width > 80 && rect.height > 35 && rect.bottom > 0 &&
        rect.top < window.innerHeight && style.visibility !== "hidden" &&
        style.display !== "none"
      );
    };
    const getText = (el) => (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
    const looksLikeLayoutText = (text) =>
      /Tevékenységnapló|Kezdőlap|Szűrők|Dátum|Emberek|A tevékenységeid a Facebookon|Facebookon végzett tevékenységed/i.test(text) &&
      text.length > 180;
    const looksLikeSectionWrapper = (text) =>
      /^(Hozzászólások|Csoportbejegyzések és -hozzászólások|Group posts and comments)\b/i.test(text);

    const dateish = /(\b20\d{2}\b|\b\d{1,2}[./-]\d{1,2}\b|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|j[aá]n|febr|m[aá]rc|[aá]pr|m[aá]j|j[uú]n|j[uú]l|szept|okt)/i;
    const actionPattern = /action|more|option|menu|művelet|további|beállítás|menü|^\s*⋯\s*$|^\s*…\s*$/i;
    const rowish = /Mihály|Varga|bejegyzést|közzé|hozzászólt|hozzászólás|válaszolt|csoport|group|posted|commented|replied/i;

    const getActionControls = (el) =>
      Array.from(el.querySelectorAll('[role="button"], button, [aria-label]')).filter((button) => {
        const label = (button.getAttribute("aria-label") || "") + " " + getText(button);
        return actionPattern.test(label);
      });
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
      document.querySelectorAll('[role="article"], [role="listitem"], [role="row"], [aria-posinset], div')
    );
    const cards = [];
    let nextId = state.nextId;
    const addCard = (el, text, snippets, source) => {
      snippets = snippets || [];
      source = source || "dom";
      if (cards.some((card) => card.element === el)) return;
      if (!el.dataset.fbCleanerId) {
        el.dataset.fbCleanerId = String(nextId);
        nextId += 1;
      }
      const actionControlCount = getActionControls(el).length;
      const dateHeaderCount = Array.from(el.querySelectorAll("h1, h2, h3")).filter((node) =>
        dateish.test(getText(node))
      ).length;
      const rect = el.getBoundingClientRect();
      cards.push({
        element: el,
        id: el.dataset.fbCleanerId,
        hasActionControl: actionControlCount > 0,
        actionControlCount,
        isSpecificActivityRow:
          actionControlCount === 1 && (dateHeaderCount === 1 || source === "menu"),
        text,
        snippets,
        top: rect.top,
        area: rect.width * rect.height,
        source
      });
    };

    // menu-pass
    for (const menuButton of Array.from(document.querySelectorAll('[role="button"], button, [aria-label]'))) {
      const label = (menuButton.getAttribute("aria-label") || "") + " " + getText(menuButton);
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
          rect.left >= 340 && text.length >= 35 && text.length <= 1800 &&
          rowish.test(text) && !looksLikeLayoutText(text) &&
          !looksLikeSectionWrapper(text) && getActionControls(current).length === 1 &&
          (dateish.test(text) || dateHeader)
        ) {
          const fullText = dateish.test(text) ? text : dateHeader + " " + text;
          if (!cards.some((card) => card.element === current)) {
            addCard(current, fullText, dateHeader ? [dateHeader] : [], "menu");
          }
          break;
        }
        current = current.parentElement;
      }
    }

    // node-pass
    for (const el of nodes) {
      if (!isVisible(el)) continue;
      const text = getText(el);
      if (text.length < 20 || text.length > 2500) continue;
      if (!dateish.test(text)) continue;
      if (looksLikeLayoutText(text)) continue;
      if (looksLikeSectionWrapper(text)) continue;
      const snippets = Array.from(el.querySelectorAll("a, abbr, time, span, strong"))
        .map((node) =>
          [node.getAttribute("aria-label"), node.getAttribute("title"), getText(node)]
            .filter(Boolean)
            .join(" ")
        )
        .filter((value) => dateish.test(value))
        .slice(0, 12);
      addCard(el, text, snippets);
    }

    state.nextId = nextId;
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
      .map((card) => ({
        id: card.id,
        hasActionControl: card.hasActionControl,
        text: card.text,
        snippets: card.snippets
      }));
  }

  // ---- public: findNext ---------------------------------------------------
  function findNext() {
    const raws = collectCards();
    for (const raw of raws) {
      const parsed = parseFacebookDate([...raw.snippets, raw.text].join("\n"));
      if (!parsed) continue;

      const key = makeCandidateKey(parsed.source, raw.text);
      if (state.processedKeys.has(key)) continue;

      // category + keyword filtering -> treat misses like skip_non_target
      if (state.filterActivities && !isTargetActivity(raw.text)) {
        state.processedKeys.add(key);
        return { skip: true, reason: "non_target", dateText: parsed.source, preview: raw.text.slice(0, 180) };
      }
      if (!matchesKeywords(raw.text)) {
        state.processedKeys.add(key);
        return { skip: true, reason: "keyword", dateText: parsed.source, preview: raw.text.slice(0, 180) };
      }

      const ms = parsed.date.getTime();
      const position = ms < state.rangeStartMs ? "older" : ms > state.rangeEndMs ? "newer" : "inside";
      state.processedKeys.add(key);
      return {
        id: raw.id,
        key,
        dateText: parsed.source,
        dateIso: parsed.date.toISOString(),
        position,
        hasActionControl: raw.hasActionControl,
        preview: raw.text.slice(0, 180)
      };
    }
    return null;
  }

  // ---- marking (ported) ---------------------------------------------------
  function mark(id, status) {
    const el = document.querySelector('[data-fb-cleaner-id="' + cssEscape(id) + '"]');
    if (!el) return false;
    const colors = { dry: "#34d399", new: "#38bdf8", old: "#64748b", failed: "#fb7185" };
    const color = colors[status] || "#00a884";
    el.dataset.fbCleanerSeen = status;
    el.style.outline = "3px solid " + color;
    el.style.outlineOffset = "2px";
    el.style.boxShadow = "0 0 0 4px " + color + "33";
    el.style.borderRadius = "8px";
    return true;
  }
  function cssEscape(value) {
    return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  }

  // ---- delete (ported clickByText / clickLikelyMenuButton) ---------------
  function visible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
  }
  function getText(el) {
    return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function openMenuIn(card) {
    // 1) aria-labelled menu buttons
    for (const label of MENU_LABELS) {
      const btn = Array.from(card.querySelectorAll("[aria-label]")).find((b) => {
        const a = (b.getAttribute("aria-label") || "").toLowerCase();
        return a.includes(label.toLowerCase()) && visible(b);
      });
      if (btn) {
        btn.click();
        return true;
      }
    }
    // 2) scored "likely menu button"
    const buttons = Array.from(card.querySelectorAll('[role="button"], button')).filter(visible);
    const scored = [];
    for (const el of buttons) {
      const text = getText(el);
      if (text.length > 30) continue;
      const aria = el.getAttribute("aria-label") || "";
      const rect = el.getBoundingClientRect();
      const labelScore = /action|more|option|menu|művelet|további|beállítás|menü|⋯|…/i.test(aria + " " + text) ? 100 : 0;
      const sizeScore = rect.width <= 72 && rect.height <= 72 ? 20 : 0;
      const popupScore = el.getAttribute("aria-haspopup") === "menu" ? 30 : 0;
      const rightScore = Math.max(0, Math.round(rect.left / 100));
      scored.push({ el, score: labelScore + sizeScore + popupScore + rightScore - rect.top / 1000 });
    }
    scored.sort((a, b) => b.score - a.score);
    for (const c of scored.slice(0, 5)) {
      try {
        c.el.click();
        return true;
      } catch (e) {}
    }
    return false;
  }

  function clickByText(texts) {
    for (const text of texts) {
      const re = new RegExp("^\\s*" + escapeRegExp(text) + "\\s*$", "i");
      const nodes = Array.from(
        document.querySelectorAll('[role="menuitem"], [role="button"], button, span, div')
      );
      for (const node of nodes) {
        if (re.test(getText(node)) && visible(node)) {
          try {
            node.click();
            return true;
          } catch (e) {}
        }
      }
    }
    return false;
  }

  async function deleteCandidate(id) {
    const card = document.querySelector('[data-fb-cleaner-id="' + cssEscape(id) + '"]');
    if (!card) return false;
    card.scrollIntoView({ block: "center" });
    await sleep(300);
    if (!openMenuIn(card)) return false;
    await sleep(state.slowMs || 700);
    if (!clickByText(DELETE_TEXTS)) {
      try { document.activeElement && document.activeElement.blur(); } catch (e) {}
      return false;
    }
    await sleep(state.slowMs || 700);
    clickByText(CONFIRM_TEXTS);
    await sleep(state.slowMs || 700);
    return true;
  }

  // ---- scrolling (ported) -------------------------------------------------
  function isActivityArea(el) {
    const rect = el.getBoundingClientRect();
    return (
      rect.width > 200 && rect.height > 120 && rect.bottom > 0 &&
      rect.top < innerHeight && rect.left >= 340 && rect.left <= innerWidth * 0.75
    );
  }
  function scrollState() {
    const doc = document.scrollingElement || document.documentElement;
    return [
      "doc:" + Math.round(doc.scrollTop) + ":" + doc.scrollHeight + ":" + doc.clientHeight,
      ...Array.from(document.querySelectorAll("*"))
        .filter((el) => isActivityArea(el) && el.scrollHeight > el.clientHeight + 20)
        .slice(0, 30)
        .map((el) => Math.round(el.scrollTop) + ":" + el.scrollHeight + ":" + el.clientHeight)
    ].join("|");
  }
  function scrollStep() {
    const scrollables = Array.from(document.querySelectorAll("*"))
      .filter((el) => {
        const style = getComputedStyle(el);
        return (
          isActivityArea(el) && el.scrollHeight > el.clientHeight + 20 &&
          /(auto|scroll|overlay)/.test(style.overflowY)
        );
      })
      .sort((a, b) => b.scrollHeight - b.clientHeight - (a.scrollHeight - a.clientHeight));
    let moved = 0;
    for (const target of scrollables.slice(0, 8)) {
      const before = target.scrollTop;
      target.scrollTop = Math.min(target.scrollHeight, target.scrollTop + Math.round(target.clientHeight * 0.9));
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
  }

  function hasNoVisibleActivity() {
    const text = (document.body.innerText || "").replace(/\s+/g, " ");
    return /Nincs megjelen(?:í|i)thető tartalom|No content to show|No activity to show|There(?:'|’)s nothing to show/i.test(text);
  }

  // ---- auth detection (ported getAuthState/hasLoginInput/isUnavailable) ---
  function hasLoginInput() {
    const el = document.querySelector('input[name="email"], input[name="pass"], input[type="password"]');
    return !!el && visible(el);
  }
  function isUnavailable() {
    const text = (document.body.innerText || "");
    return /this page isn't available|page isn't available|this content isn't available|ez az oldal jelenleg nem|oldal jelenleg nem/i.test(text);
  }
  function authState() {
    if (hasLoginInput()) return "login";
    const url = location.href;
    if (/checkpoint|two_factor|login|confirmemail|recover/i.test(url)) return "checkpoint";
    const text = (document.body.innerText || "");
    if (/approve|approval|check your notifications|another device|two-factor|two factor|authentication|security check|checkpoint|jóváhagy|értesítés|másik eszköz|biztonsági ellenőrzés/i.test(text)) {
      return "checkpoint";
    }
    if (isUnavailable()) return "unavailable";
    return "ready";
  }

  // ---- install ------------------------------------------------------------
  window.__fbCleaner = {
    __installed: true,
    init(config) {
      state.rangeStartMs = config.rangeStartMs;
      state.rangeEndMs = config.rangeEndMs;
      state.categoryKey = config.categoryKey;
      state.filterActivities = config.filterActivities !== false;
      state.keywords = Array.isArray(config.keywords) ? config.keywords : [];
      state.slowMs = config.slowMs || 700;
      state.processedKeys = new Set();
      state.nextId = 1;
      return true;
    },
    resetSeen() {
      state.processedKeys = new Set();
      return true;
    },
    findNext,
    mark,
    deleteCandidate,
    scrollStep,
    scrollState,
    hasNoVisibleActivity,
    authState
  };
})();
