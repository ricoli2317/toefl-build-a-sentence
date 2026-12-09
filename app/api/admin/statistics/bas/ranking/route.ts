import { createServiceSupabase } from "@/lib/supabase/server";
import { loadBasRanking } from "@/lib/adminStatistics/basRanking.server";
import {
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import {
  normalizeSearchTerm,
  parseStatisticsPage,
  parseStatisticsPageSize
} from "@/lib/adminStatistics/query";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const resolved = resolveStatisticsRange({
    kind: url.searchParams.get("range"),
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to")
  });
  if (resolved.error || !resolved.range) {
    return statisticsJson({ error: resolved.error ?? "统计时间范围无效。" }, undefined, 400);
  }

  const page = parseStatisticsPage(url.searchParams.get("page"));
  const pageSize = parseStatisticsPageSize(
    url.searchParams.get("pageSize"),
    10,
    200
  );
  const search = normalizeSearchTerm(url.searchParams.get("search"));

  try {
    const db = createServiceSupabase();
    const result = await loadBasRanking(db, {
      range: resolved.range,
      search,
      page,
      pageSize
    });
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("BAS ranking", error);
    return statisticsJson(
      { error: "BAS 统计加载失败，请稍后重试。" },
      undefined,
      500
    );
  }
}
