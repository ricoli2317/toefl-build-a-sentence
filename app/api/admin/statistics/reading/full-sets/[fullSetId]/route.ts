import { createServiceSupabase } from "@/lib/supabase/server";
import { loadReadingFullSetDetail } from "@/lib/adminStatistics/readingDetail.server";
import {
  isMissingStatisticsRpc,
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: { fullSetId: string } }
) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const fullSetId = safeDecode(context.params.fullSetId ?? "").trim();
  if (!fullSetId || fullSetId.length > 100) {
    return statisticsJson({ error: "缺少有效的 Full Set 标识。" }, undefined, 400);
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
    const result = await loadReadingFullSetDetail(db, {
      range: resolved.range,
      fullSetId
    });
    if (!result) {
      return statisticsJson({ error: "未找到该 Full Set。" }, undefined, 404);
    }
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("Reading Full Set detail", error);
    return statisticsJson(
      {
        error: isMissingStatisticsRpc(error)
          ? "Full Set 统计 RPC 尚未部署，请先执行 Phase 5 迁移。"
          : "Full Set 统计加载失败，请稍后重试。"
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
