import { createServiceSupabase } from "@/lib/supabase/server";
import { loadReadingErrorAnswerStudents } from "@/lib/adminStatistics/readingDetail.server";
import {
  isMissingStatisticsRpc,
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range";
import { isReadingMaterialTab } from "@/lib/adminStatistics/reading";
import {
  isCtwSlotPointIdentity,
  normalizeReadingPointIdentity
} from "@/lib/adminStatistics/readingDetail";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: { itemId: string; questionId: string } }
) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const itemId = safeDecode(context.params.itemId ?? "").trim();
  const pointIdentity = normalizeReadingPointIdentity(
    safeDecode(context.params.questionId ?? "")
  );
  if (!itemId || itemId.length > 200 || !pointIdentity || pointIdentity.length > 300) {
    return statisticsJson({ error: "缺少有效的阅读材料或题目标识。" }, undefined, 400);
  }

  const url = new URL(request.url);
  const tab = url.searchParams.get("tab");
  if (!isReadingMaterialTab(tab)) {
    return statisticsJson({ error: "缺少有效的阅读题型。" }, undefined, 400);
  }
  if (tab === "ctw" && !isCtwSlotPointIdentity(pointIdentity)) {
    return statisticsJson(
      { error: "CTW 错误答案学生名单必须包含具体填空 slot 身份。" },
      undefined,
      400
    );
  }
  if (tab !== "ctw" && isCtwSlotPointIdentity(pointIdentity)) {
    return statisticsJson(
      { error: "该阅读题型不接受填空 slot 身份。" },
      undefined,
      400
    );
  }

  const detailContext = url.searchParams.get("context") === "rap-category"
    ? "rap-category"
    : "material";
  const category = safeDecode(url.searchParams.get("category") ?? "").trim() || null;
  if (detailContext === "rap-category" && (tab !== "rap" || !category)) {
    return statisticsJson(
      { error: "RAP 题型分类口径需要题型分类和 RAP 题目。" },
      undefined,
      400
    );
  }

  const rawSelection = url.searchParams.get("selection");
  const selection = rawSelection === "first" ? "first" : "all";
  const answerGroupKey = (url.searchParams.get("key") ?? "").trim();
  if (!answerGroupKey || answerGroupKey.length > 300) {
    return statisticsJson({ error: "缺少有效的错误答案标识。" }, undefined, 400);
  }
  const rawPage = url.searchParams.get("page");
  const page = /^\d+$/.test(rawPage ?? "") ? Math.max(1, Number(rawPage)) : 1;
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
    const result = await loadReadingErrorAnswerStudents(db, {
      range: resolved.range,
      tab,
      itemId,
      pointIdentity,
      context: detailContext,
      category,
      selection,
      answerGroupKey,
      page
    });
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("Reading error answer students", error);
    return statisticsJson(
      {
        error: isMissingStatisticsRpc(error)
          ? "阅读错误答案学生统计 RPC 尚未部署，请先执行 Phase 5 迁移。"
          : "阅读错误答案学生名单加载失败，请稍后重试。"
      },
      undefined,
      isMissingStatisticsRpc(error) ? 503 : 500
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
