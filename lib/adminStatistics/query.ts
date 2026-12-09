import type {
  BasErrorAnswerSelection,
  BasQuestionStatisticsContext,
  StatisticsTiming
} from "./types.ts";

export const MAX_SEARCH_LENGTH = 200;
export const MAX_STATISTICS_PAGE = 10_000;
export const MAX_STATISTICS_PAGE_SIZE = 200;

/**
 * Search text is normalized for case/width-insensitive matching. The value is
 * capped so a URL cannot force a large catalog comparison.
 */
export function normalizeSearchTerm(
  value: string | null | undefined,
  maxLength: number = MAX_SEARCH_LENGTH
): string {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, Math.max(1, maxLength));
}

export function parseStatisticsPage(
  value: string | null | undefined,
  maxPage: number = MAX_STATISTICS_PAGE
): number {
  const raw = String(value ?? "").trim();
  if (!/^\d+$/.test(raw)) return 1;
  const page = Number(raw);
  if (!Number.isSafeInteger(page) || page < 1) return 1;
  return Math.min(page, maxPage);
}

export function parseStatisticsPageSize(
  value: string | null | undefined,
  fallback: number,
  maxPageSize: number = MAX_STATISTICS_PAGE_SIZE
): number {
  const raw = String(value ?? "").trim();
  if (!/^\d+$/.test(raw)) return fallback;
  const pageSize = Number(raw);
  if (!Number.isSafeInteger(pageSize) || pageSize < 1) return fallback;
  return Math.min(pageSize, Math.max(1, maxPageSize));
}

/**
 * The detail route must know which statistics context produced the numbers.
 * A missing/invalid context is rejected instead of silently choosing one.
 */
export function parseBasQuestionContext(
  value: string | null | undefined
): BasQuestionStatisticsContext | null {
  const normalized = String(value ?? "").trim();
  return normalized === "set" || normalized === "grammar" ? normalized : null;
}

export function parseBasErrorAnswerSelection(
  value: string | null | undefined
): BasErrorAnswerSelection {
  return String(value ?? "").trim() === "first" ? "first" : "all";
}

/** Escapes user text for a PostgREST ilike pattern (backslash is the escape). */
export function escapeLikePattern(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function buildServerTiming(timing: StatisticsTiming): string {
  const entries = [
    ["metadata", timing.metadataMs],
    ["rpc", timing.rpcMs],
    ["total", timing.totalMs]
  ] as const;
  return entries
    .filter(([, duration]) => Number.isFinite(duration) && duration >= 0)
    .map(([name, duration]) => `${name};dur=${duration.toFixed(1)}`)
    .join(", ");
}

export function roundMilliseconds(value: number): number {
  return Math.max(0, Math.round(value * 10) / 10);
}
