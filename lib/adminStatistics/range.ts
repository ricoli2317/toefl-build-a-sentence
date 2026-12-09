import type { StatisticsRange, StatisticsRangeKind } from "./types.ts";

export const BEIJING_TIME_ZONE = "Asia/Shanghai";

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export type StatisticsRangeInput = {
  kind?: string | null;
  from?: string | null;
  to?: string | null;
};

export type ResolvedStatisticsRange =
  | { range: StatisticsRange; error: null }
  | { range: null; error: string };

export function isStatisticsRangeKind(value: unknown): value is StatisticsRangeKind {
  return (
    value === "all" ||
    value === "7d" ||
    value === "30d" ||
    value === "90d" ||
    value === "custom"
  );
}

/** The current Beijing calendar date, independent of the server timezone. */
export function beijingToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BEIJING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Adds calendar days to a YYYY-MM-DD date without touching local timezones. */
export function addCalendarDays(value: string, days: number): string {
  if (!isValidIsoDate(value)) throw new Error("INVALID_ISO_DATE");
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

/**
 * Resolves the confirmed page time filter. First-practice identity is fixed by
 * the Phase 1 RPCs before this range is applied; this helper only computes the
 * inclusive Beijing calendar bounds.
 */
export function resolveStatisticsRange(
  input: StatisticsRangeInput,
  now: Date = new Date()
): ResolvedStatisticsRange {
  const rawKind = input.kind ?? "all";
  if (rawKind === "") {
    return {
      range: { kind: "all", from: null, to: null, label: "全部时间" },
      error: null
    };
  }
  if (!isStatisticsRangeKind(rawKind)) {
    return { range: null, error: "统计时间范围无效。" };
  }

  if (rawKind === "all") {
    return {
      range: { kind: "all", from: null, to: null, label: "全部时间" },
      error: null
    };
  }

  if (rawKind === "custom") {
    const from = (input.from ?? "").trim();
    const to = (input.to ?? "").trim();
    if (!isValidIsoDate(from) || !isValidIsoDate(to)) {
      return { range: null, error: "请选择有效的开始和结束日期。" };
    }
    if (from > to) {
      return { range: null, error: "开始日期不能晚于结束日期。" };
    }
    return {
      range: {
        kind: "custom",
        from,
        to,
        label: `${from} 至 ${to}`
      },
      error: null
    };
  }

  const days = rawKind === "7d" ? 7 : rawKind === "30d" ? 30 : 90;
  const to = beijingToday(now);
  const from = addCalendarDays(to, -(days - 1));
  return {
    range: {
      kind: rawKind,
      from,
      to,
      label: `最近 ${days} 天（${from} 至 ${to}）`
    },
    error: null
  };
}

export function statisticsRangeSearchParams(range: {
  kind: StatisticsRangeKind;
  from?: string | null;
  to?: string | null;
}): URLSearchParams {
  const params = new URLSearchParams();
  params.set("range", range.kind);
  if (range.kind === "custom") {
    if (range.from) params.set("from", range.from);
    if (range.to) params.set("to", range.to);
  }
  return params;
}
