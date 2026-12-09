import { createServiceSupabase } from "@/lib/supabase/server";
import { loadBasErrorAnswers } from "@/lib/adminStatistics/basSet.server";
import {
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import {
  parseBasErrorAnswerSelection,
  parseStatisticsPage
} from "@/lib/adminStatistics/query";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: { itemId: string; questionIdentity: string } }
) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const itemId = safeDecode(context.params.itemId ?? "").trim();
  const questionIdentity = safeDecode(
    context.params.questionIdentity ?? ""
  ).trim();
  if (!itemId || itemId.length > 200) {
    return statisticsJson({ error: "缺少有效的套题标识。" }, undefined, 400);
  }
  if (!questionIdentity || questionIdentity.length > 200) {
    return statisticsJson({ error: "缺少有效的题目标识。" }, undefined, 400);
  }

  const url = new URL(request.url);
  const resolved = resolveStatisticsRange({
    kind: url.searchParams.get("range"),
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to")
  });
  if (resolved.error || !resolved.range) {
    return statisticsJson(
      { error: resolved.error ?? "统计时间范围无效。" },
      undefined,
      400
    );
  }

  try {
    const db = createServiceSupabase();
    const result = await loadBasErrorAnswers(db, {
      range: resolved.range,
      itemId,
      questionIdentity,
      selection: parseBasErrorAnswerSelection(url.searchParams.get("selection")),
      page: parseStatisticsPage(url.searchParams.get("page"))
    });
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("BAS error answers", error);
    return statisticsJson(
      { error: "错误答案统计加载失败，请稍后重试。" },
      undefined,
      500
    );
  }
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
