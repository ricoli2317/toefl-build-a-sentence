import { createServiceSupabase } from "@/lib/supabase/server";
import {
  isMissingStatisticsRpc,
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
import { loadReadingFullSetRanking, loadReadingMaterialRanking } from "@/lib/adminStatistics/readingRanking.server";
import { isReadingMaterialTab, isReadingTab } from "@/lib/adminStatistics/reading.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const tab = url.searchParams.get("tab");
  if (!isReadingTab(tab)) {
    return statisticsJson({ error: "请选择有效的阅读统计题型。" }, undefined, 400);
  }
  const resolved = resolveStatisticsRange({
    kind: url.searchParams.get("range"),
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to")
  });
  if (resolved.error || !resolved.range) {
    return statisticsJson({ error: resolved.error ?? "统计时间范围无效。" }, undefined, 400);
  }

  const page = parseStatisticsPage(url.searchParams.get("page"));
  const pageSize = parseStatisticsPageSize(url.searchParams.get("pageSize"), 10, 200);
  const search = normalizeSearchTerm(url.searchParams.get("search"));

  try {
    const db = createServiceSupabase();
    const result = tab === "full-set"
      ? await loadReadingFullSetRanking(db, {
          range: resolved.range,
          search,
          page,
          pageSize
        })
      : isReadingMaterialTab(tab)
        ? await loadReadingMaterialRanking(db, {
            tab,
            range: resolved.range,
            search,
            page,
            pageSize
          })
        : null;
    if (!result) {
      return statisticsJson({ error: "请选择有效的阅读统计题型。" }, undefined, 400);
    }
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("Reading ranking", error);
    if (isMissingStatisticsRpc(error)) {
      return statisticsJson(
        {
          error: tab === "full-set"
            ? "阅读 Full Set 统计 RPC 尚未部署，请先执行 Phase 4 SQL 迁移。"
            : "阅读题库搜索 RPC 尚未部署，请先执行 Phase 4 SQL 迁移。"
        },
        undefined,
        503
      );
    }
    return statisticsJson(
      { error: "阅读统计加载失败，请稍后重试。" },
      undefined,
      500
    );
  }
}
