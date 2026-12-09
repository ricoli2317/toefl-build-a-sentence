import { createServiceSupabase } from "@/lib/supabase/server";
import {
  isMissingStatisticsRpc,
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import { parseStatisticsPage, parseStatisticsPageSize } from "@/lib/adminStatistics/query";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range";
import { loadReadingCategoryDetail } from "@/lib/adminStatistics/readingAnalysis.server";
import {
  isReadingCategoryDimension,
  isReadingMaterialTab
} from "@/lib/adminStatistics/reading";

export const dynamic = "force-dynamic";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function GET(
  request: Request,
  { params }: { params: { category: string } }
) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const tab = url.searchParams.get("tab");
  if (!isReadingMaterialTab(tab)) {
    return statisticsJson({ error: "请选择有效的阅读题型。" }, undefined, 400);
  }
  const dimension = url.searchParams.get("dimension");
  if (!isReadingCategoryDimension(dimension)) {
    return statisticsJson({ error: "请选择有效的阅读分类维度。" }, undefined, 400);
  }
  if (tab === "ctw" && dimension !== "theme") {
    return statisticsJson({ error: "CTW 仅支持主题分类。" }, undefined, 400);
  }
  if (tab === "rdl" && dimension !== "material_type") {
    return statisticsJson({ error: "RDL 仅支持材料类型分类。" }, undefined, 400);
  }
  if (tab === "rap" && dimension !== "theme" && dimension !== "question_category") {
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

  const category = safeDecode(params.category ?? "").trim();
  if (!category) {
    return statisticsJson({ error: "请选择有效的阅读分类。" }, undefined, 400);
  }

  try {
    const db = createServiceSupabase();
    const result = await loadReadingCategoryDetail(db, {
      tab,
      dimension,
      category,
      range: resolved.range,
      page: parseStatisticsPage(url.searchParams.get("page")),
      pageSize: parseStatisticsPageSize(url.searchParams.get("pageSize"), 10, 200)
    });
    if (!result) {
      return statisticsJson({ error: "未找到该阅读分类。" }, undefined, 404);
    }
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("Reading category ranking", error);
    if (isMissingStatisticsRpc(error)) {
      return statisticsJson(
        { error: "阅读分类排行 RPC 尚未部署，请先执行 Phase 4 SQL 迁移。" },
        undefined,
        503
      );
    }
    return statisticsJson(
      { error: "阅读分类排行加载失败，请稍后重试。" },
      undefined,
      500
    );
  }
}
