import { NextResponse } from "next/server";
import { bearerToken, requireAdmin } from "@/lib/auth";
import { buildServerTiming } from "./query.ts";
import type { StatisticsTiming } from "./types.ts";

export async function requireStatisticsAdmin(request: Request): Promise<
  | { response: NextResponse; userId: null }
  | { response: null; userId: string }
> {
  const auth = await requireAdmin(bearerToken(request));
  if (auth.error || !auth.userId || auth.role !== "admin") {
    return {
      response: statisticsJson(
        { error: auth.role ? "无权查看 Admin 统计。" : "请先登录管理员账号。" },
        undefined,
        auth.role ? 403 : 401
      ),
      userId: null
    };
  }
  return { response: null, userId: auth.userId };
}

export function statisticsJson(
  data: unknown,
  timing?: StatisticsTiming,
  status: number = 200
): NextResponse {
  const headers = new Headers();
  headers.set("Cache-Control", "no-store");
  if (timing) headers.set("Server-Timing", buildServerTiming(timing));
  return NextResponse.json(data, { status, headers });
}

export function logStatisticsError(scope: string, error: unknown) {
  console.error(`[admin-statistics] ${scope}`, {
    message: error instanceof Error ? error.message : String(error)
  });
}

/**
 * Distinguishes an undeployed read-only statistics RPC from a real query
 * failure. The UI can then state that the Phase 4 migration is pending instead
 * of presenting the condition as empty data.
 */
export function isMissingStatisticsRpc(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /PGRST202|Could not find the function|function .* does not exist/i.test(message);
}
