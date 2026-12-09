import { createServiceSupabase } from "@/lib/supabase/server";
import { loadBasSetDetail } from "@/lib/adminStatistics/basSet.server";
import {
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: { itemId: string } }
) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const itemId = safeDecode(context.params.itemId ?? "").trim();
  if (!itemId || itemId.length > 200) {
    return statisticsJson({ error: "缺少有效的套题标识。" }, undefined, 400);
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
    const result = await loadBasSetDetail(db, {
      range: resolved.range,
      itemId
    });
    if (!result) {
      return statisticsJson({ error: "未找到该套题。" }, undefined, 404);
    }
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("BAS set detail", error);
    return statisticsJson(
      { error: "套题统计加载失败，请稍后重试。" },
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
