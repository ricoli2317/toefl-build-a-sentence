import { createServiceSupabase } from "@/lib/supabase/server";
import {
  isMissingStatisticsRpc,
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range";
import { loadReadingAnalysis } from "@/lib/adminStatistics/readingAnalysis.server";
import {
  isReadingCategoryDimension,
  isReadingTab
} from "@/lib/adminStatistics/reading";
import { readingTabDimension } from "@/lib/adminStatistics/readingRoutes";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const tab = url.searchParams.get("tab");
  if (!isReadingTab(tab)) {
    return statisticsJson({ error: "请选择有效的阅读统计题型。" }, undefined, 400);
  }
  const rawDimension = url.searchParams.get("dimension");
  if (rawDimension && !isReadingCategoryDimension(rawDimension)) {
    return statisticsJson({ error: "请选择有效的阅读分类维度。" }, undefined, 400);
  }
  if (tab === "full-set" && rawDimension) {
    return statisticsJson({ error: "Full Set 不使用阅读分类维度。" }, undefined, 400);
  }
  if (tab === "ctw" && rawDimension && rawDimension !== "theme") {
    return statisticsJson({ error: "CTW 仅支持主题分类。" }, undefined, 400);
  }
  if (tab === "rdl" && rawDimension && rawDimension !== "material_type") {
    return statisticsJson({ error: "RDL 仅支持材料类型分类。" }, undefined, 400);
  }
  if (
    tab === "rap"
    && rawDimension
    && rawDimension !== "theme"
    && rawDimension !== "question_category"
  ) {
    return statisticsJson({ error: "RAP 仅支持题型或主题分类。" }, undefined, 400);
  }

  const resolved = resolveStatisticsRange({
    kind: url.searchParams.get("range"),
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to")
  });
  if (resolved.error || !resolved.range) {
    return statisticsJson({ error: resolved.error ?? "统计时间范围无效。" }, undefined, 400);
  }

  const dimension = readingTabDimension(tab, rawDimension);
  try {
    const db = createServiceSupabase();
    const result = await loadReadingAnalysis(db, {
      tab,
      dimension: dimension ?? "theme",
      range: resolved.range
    });
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("Reading analysis", error);
    if (isMissingStatisticsRpc(error)) {
      return statisticsJson(
        { error: "阅读专项分析 RPC 尚未部署，请先执行 Phase 4 SQL 迁移。" },
        undefined,
        503
      );
    }
    return statisticsJson(
      { error: "阅读专项分析加载失败，请稍后重试。" },
      undefined,
      500
    );
  }
}
