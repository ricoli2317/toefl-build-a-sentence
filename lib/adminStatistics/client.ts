import { createBrowserSupabase } from "@/lib/supabase/client";
import { statisticsRangeSearchParams } from "./range.ts";
import type { StatisticsRangeKind } from "./types.ts";

type ErrorPayload = { error?: string };

/**
 * Browser fetch for Admin statistics. The access token is the normal Supabase
 * user session; the service role key never reaches the browser.
 */
export async function fetchAdminStatistics<T>(
  path: string,
  signal?: AbortSignal
): Promise<T> {
  const { data: { session } } = await createBrowserSupabase().auth.getSession();
  if (!session?.access_token) {
    throw new Error("登录状态已失效，请重新登录。");
  }
  const response = await fetch(path, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${session.access_token}` },
    signal
  });
  const payload = await response.json().catch(() => ({})) as T & ErrorPayload;
  if (!response.ok || payload.error) {
    throw new Error(payload.error || "统计加载失败，请稍后重试。");
  }
  return payload;
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

export function statisticsErrorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function rangeQueryString(range: {
  kind: StatisticsRangeKind;
  from?: string | null;
  to?: string | null;
}): string {
  return statisticsRangeSearchParams(range).toString();
}

export function rangeDependencyKey(range: {
  kind: StatisticsRangeKind;
  from?: string | null;
  to?: string | null;
}): string {
  return `${range.kind}:${range.from ?? ""}:${range.to ?? ""}`;
}
