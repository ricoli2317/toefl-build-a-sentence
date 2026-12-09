import { statisticsRangeSearchParams } from "./range.ts";
import type {
  BasQuestionStatisticsContext,
  StatisticsRangeKind
} from "./types.ts";

/** Confirmed Phase 2 navigation contract plus Phase 3 detail routes. */

export const BAS_STATISTICS_HOME_HREF = "/teacher/sets";

export type BasStatisticsNavigationRange = {
  kind: StatisticsRangeKind;
  from?: string | null;
  to?: string | null;
};

export type BasHomeReturnContext = {
  search?: string;
  /** Number of already loaded 10-row home pages to restore. */
  pages?: number;
};

export function basStatisticsHomeHref(input?: {
  range?: BasStatisticsNavigationRange;
  search?: string;
  pages?: number;
}): string {
  const params = new URLSearchParams();
  if (input?.range && input.range.kind !== "all") {
    const rangeParams = statisticsRangeSearchParams(input.range);
    rangeParams.forEach((value, key) => params.set(key, value));
  }
  const search = input?.search?.trim();
  if (search) params.set("search", search);
  const pages = clampPages(input?.pages);
  if (pages > 1) params.set("pages", String(pages));
  const query = params.toString();
  return query ? `${BAS_STATISTICS_HOME_HREF}?${query}` : BAS_STATISTICS_HOME_HREF;
}

export function basSetStatisticsHref(
  itemId: string,
  input?: {
    range?: BasStatisticsNavigationRange;
    home?: BasHomeReturnContext;
  }
): string {
  const params = detailSearchParams(input?.range);
  if (input?.home) {
    params.set("back", "home");
    const search = input.home.search?.trim();
    if (search) params.set("search", search);
    const pages = clampPages(input.home.pages);
    if (pages > 1) params.set("pages", String(pages));
  }
  const query = params.toString();
  const base = `/teacher/sets/${encodeURIComponent(itemId)}/statistics`;
  return query ? `${base}?${query}` : base;
}

export function basQuestionStatisticsHref(
  itemId: string,
  questionIdentity: string,
  input: {
    context: BasQuestionStatisticsContext;
    range?: BasStatisticsNavigationRange;
    category?: string | null;
    home?: BasHomeReturnContext;
  }
): string {
  const params = detailSearchParams(input.range);
  params.set("context", input.context);
  if (input.context === "grammar") {
    const category = input.category?.trim();
    if (category) params.set("category", category);
  } else if (input.home) {
    params.set("back", "home");
    const search = input.home.search?.trim();
    if (search) params.set("search", search);
    const pages = clampPages(input.home.pages);
    if (pages > 1) params.set("pages", String(pages));
  }
  const base = `/teacher/sets/${encodeURIComponent(itemId)}/statistics/questions/${encodeURIComponent(questionIdentity)}`;
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

function detailSearchParams(range?: BasStatisticsNavigationRange) {
  if (!range || range.kind === "all") return new URLSearchParams();
  return statisticsRangeSearchParams(range);
}

function clampPages(value: number | undefined) {
  if (!value || !Number.isFinite(value)) return 1;
  return Math.min(Math.max(Math.round(value), 1), 20);
}

export function basGrammarCategoryHref(
  category: string,
  range?: { kind: StatisticsRangeKind; from?: string | null; to?: string | null }
): string {
  const base = `/teacher/sets/grammar/${encodeURIComponent(category)}`;
  if (!range || range.kind === "all") return base;
  return `${base}?${statisticsRangeSearchParams(range).toString()}`;
}

export type StudentStatisticsSource =
  | "bas"
  | "reading"
  | "bas-question"
  | "reading-question";

export function isStudentStatisticsSource(
  value: unknown
): value is StudentStatisticsSource {
  return (
    value === "bas" ||
    value === "reading" ||
    value === "bas-question" ||
    value === "reading-question"
  );
}

export function parseStudentStatisticsSource(
  value: unknown
): StudentStatisticsSource | null {
  return isStudentStatisticsSource(value) ? value : null;
}

export type UnifiedStudentStatisticsNavigation = {
  range?: BasStatisticsNavigationRange;
  mode?: "first" | "all" | "latest";
  source?: StudentStatisticsSource;
  back?: string | null;
};

/**
 * Phase 6 unified student statistics entry. Range, ability mode and the source
 * page are kept in the URL. `back` is restricted to a local teacher path so the
 * page can never be used as an open redirect.
 */
export function unifiedStudentStatisticsHref(
  studentId: string,
  input?: UnifiedStudentStatisticsNavigation
): string {
  const params = new URLSearchParams();
  if (input?.range && input.range.kind !== "all") {
    statisticsRangeSearchParams(input.range).forEach((value, key) =>
      params.set(key, value)
    );
  }
  if (input?.mode && input.mode !== "first") params.set("mode", input.mode);
  if (input?.source) params.set("source", input.source);
  const back = safeStudentStatisticsBackHref(input?.back);
  if (back) params.set("back", back);
  const query = params.toString();
  const base = `/teacher/students/${encodeURIComponent(studentId)}/statistics`;
  return query ? `${base}?${query}` : base;
}

export function safeStudentStatisticsBackHref(value: unknown): string | null {
  const text = String(value ?? "").trim();
  if (!text.startsWith("/teacher/")) return null;
  if (text.startsWith("//")) return null;
  if (/[\r\n\t]/.test(text)) return null;
  return text.length <= 2000 ? text : null;
}

export function defaultStudentStatisticsBackHref(
  source: StudentStatisticsSource | null | undefined
): string {
  return source === "reading" || source === "reading-question"
    ? "/teacher/reading/statistics"
    : BAS_STATISTICS_HOME_HREF;
}

export function studentStatisticsSourceFromBack(
  back: string | null | undefined
): StudentStatisticsSource | null {
  const safe = safeStudentStatisticsBackHref(back);
  if (!safe) return null;
  if (safe.startsWith("/teacher/reading/statistics/materials") && safe.includes("/questions/")) {
    return "reading-question";
  }
  if (safe.startsWith("/teacher/reading/")) return "reading";
  if (safe.startsWith("/teacher/sets/") && safe.includes("/questions/")) {
    return "bas-question";
  }
  return "bas";
}

export function studentStatisticsSourceLabel(
  source: StudentStatisticsSource | null | undefined
): string {
  if (source === "reading-question") return "返回阅读原题目";
  if (source === "reading") return "返回阅读统计";
  if (source === "bas-question") return "返回 BAS 原题目";
  return "返回 BAS 统计";
}

export type StudentStatisticsApiSection =
  | "summary"
  | "ability"
  | "categories"
  | "categories-fixed"
  | "weak"
  | "history";

export function studentStatisticsApiPath(
  studentId: string,
  section: StudentStatisticsApiSection
): string {
  return `/api/admin/statistics/students/${encodeURIComponent(studentId)}/${section}`;
}

export function basGrammarCategoryApiPath(
  category: string,
  range?: { kind: StatisticsRangeKind; from?: string | null; to?: string | null }
): string {
  const base = `/api/admin/statistics/bas/grammar/${encodeURIComponent(category)}`;
  if (!range || range.kind === "all") return base;
  return `${base}?${statisticsRangeSearchParams(range).toString()}`;
}
