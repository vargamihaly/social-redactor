// Facebook Activity Log URL building + date-range helpers.
// Ported from scripts/delete-facebook-comments.mjs (makeActivityUrl, makeRange,
// listMonthsNewestFirst, listYearsNewestFirst, parseMonth).

import type { CategoryDef, CategoryKey } from "../../shared/types";

export const DEFAULT_PROFILE_ID = "100000561661002";

export const CATEGORIES: Record<CategoryKey, CategoryDef> = {
  COMMENTSCLUSTER: { key: "COMMENTSCLUSTER", slug: "comments", label: "Comments" },
  GROUPPOSTS: { key: "GROUPPOSTS", slug: "group-posts", label: "Group posts/comments" },
  // category_key is a build-time discovery task; POSTSCLUSTER is the working assumption.
  POSTSCLUSTER: { key: "POSTSCLUSTER", slug: "posts", label: "Posts" }
};

export const FACEBOOK_HOME_URL = "https://www.facebook.com/";

export interface DateFilter {
  year?: number;
  month?: number;
}

export function makeActivityUrl(
  profileId: string,
  categoryKey: string,
  dateFilter: DateFilter = {}
): string {
  const url = new URL(`https://www.facebook.com/${profileId}/allactivity`);
  url.searchParams.set("activity_history", "false");
  url.searchParams.set("category_key", categoryKey);
  url.searchParams.set("manage_mode", "false");
  url.searchParams.set("should_load_landing_page", "false");
  if (dateFilter.year) url.searchParams.set("year", String(dateFilter.year));
  if (dateFilter.month) url.searchParams.set("month", String(dateFilter.month));
  return url.toString();
}

export interface Range {
  start: Date;
  end: Date;
}

function parseMonth(value: string): { year: number; month: number } | null {
  const match = String(value).match(/^(\d{4})(?:[-/.](\d{1,2}))?$/);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2] ?? 1) };
}

/** Accepts YYYY-MM or YYYY-MM-DD; from = newest, to = oldest (inclusive). */
export function makeRange(fromText: string, toText: string): Range {
  const from = parseMonth(fromText.slice(0, 7));
  const to = parseMonth(toText.slice(0, 7));
  if (!from || !to) throw new Error("Use from/to as YYYY-MM or YYYY-MM-DD.");
  const start = new Date(Date.UTC(to.year, to.month - 1, 1));
  const end = new Date(Date.UTC(from.year, from.month, 0, 23, 59, 59, 999));
  if (start > end) throw new Error("'to' must be older than 'from'.");
  return { start, end };
}

export function listMonthsNewestFirst(range: Range): Array<{ year: number; month: number }> {
  const months: Array<{ year: number; month: number }> = [];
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

export function listYearsNewestFirst(range: Range): number[] {
  const years: number[] = [];
  for (let year = range.end.getUTCFullYear(); year >= range.start.getUTCFullYear(); year -= 1) {
    years.push(year);
  }
  return years;
}
