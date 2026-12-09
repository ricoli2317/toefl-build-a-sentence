import { createServiceSupabase } from "@/lib/supabase/server";
import { loadReadingMaterialDetail } from "@/lib/adminStatistics/readingDetail.server";
import {
  isMissingStatisticsRpc,
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range";
import { isReadingMaterialTab } from "@/lib/adminStatistics/reading";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: { itemId: string } }
) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const itemId = safeDecode(context.params.itemId ?? "").trim();
  if (!itemId || itemId.length > 200) {
    return statisticsJson({ error: "缺少有效的阅读材料标识。" }, undefined, 400);
  }

  const url = new URL(request.url);
  const tab = url.searchParams.get("tab");
  if (!isReadingMaterialTab(tab)) {
    return statisticsJson({ error: "缺少有效的阅读题型。" }, undefined, 400);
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
    const result = await loadReadingMaterialDetail(db, {
      range: resolved.range,
      tab,
      itemId
    });
    if (!result) {
      return statisticsJson({ error: "未找到该阅读材料。" }, undefined, 404);
    }
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("Reading material detail", error);
    return statisticsJson(
      {
        error: isMissingStatisticsRpc(error)
          ? "阅读材料统计 RPC 尚未部署，请先执行 Phase 5 迁移。"
          : "阅读材料统计加载失败，请稍后重试。"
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
