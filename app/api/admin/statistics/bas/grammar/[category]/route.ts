import { createServiceSupabase } from "@/lib/supabase/server";
import { loadBasGrammarCategory } from "@/lib/adminStatistics/basGrammar.server";
import {
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import { parseStatisticsPage } from "@/lib/adminStatistics/query";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: { category: string } }
) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const category = (context.params.category ?? "").trim();
  if (!category) {
    return statisticsJson({ error: "缺少语法分类。" }, undefined, 400);
  }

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

  try {
    const db = createServiceSupabase();
    const result = await loadBasGrammarCategory(db, {
      range: resolved.range,
      category,
      page
    });
    if (!result) {
      return statisticsJson({ error: "未找到该语法分类。" }, undefined, 404);
    }
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("BAS grammar category", error);
    return statisticsJson(
      { error: "语法分类排行 RPC 请求失败，请稍后重试。" },
      undefined,
      500
    );
  }
}
