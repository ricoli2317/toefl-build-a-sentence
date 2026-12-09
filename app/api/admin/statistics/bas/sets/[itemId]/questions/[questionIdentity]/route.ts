import { createServiceSupabase } from "@/lib/supabase/server";
import { loadBasQuestionDetail } from "@/lib/adminStatistics/basSet.server";
import {
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import { parseBasQuestionContext } from "@/lib/adminStatistics/query";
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
  const statsContext = parseBasQuestionContext(url.searchParams.get("context"));
  if (!statsContext) {
    return statisticsJson(
      { error: "单题统计口径无效，请从套题详情或语法分类排行进入。" },
      undefined,
      400
    );
  }
  const category = (url.searchParams.get("category") ?? "").trim();
  if (statsContext === "grammar" && !category) {
    return statisticsJson({ error: "缺少语法分类。" }, undefined, 400);
  }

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
    const result = await loadBasQuestionDetail(db, {
      range: resolved.range,
      itemId,
      questionIdentity,
      context: statsContext,
      category: statsContext === "grammar" ? category : null
    });
    if (!result) {
      return statisticsJson({ error: "未找到该题目。" }, undefined, 404);
    }
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("BAS question detail", error);
    return statisticsJson(
      { error: "单题统计加载失败，请稍后重试。" },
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
