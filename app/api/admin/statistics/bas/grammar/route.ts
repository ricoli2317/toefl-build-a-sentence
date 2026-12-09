import { createServiceSupabase } from "@/lib/supabase/server";
import { loadBasGrammarOverview } from "@/lib/adminStatistics/basGrammar.server";
import {
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const resolved = resolveStatisticsRange({
    kind: url.searchParams.get("range"),
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to")
  });
  if (resolved.error || !resolved.range) {
    return statisticsJson({ error: resolved.error ?? "统计时间范围无效。" }, undefined, 400);
  }

  try {
    const db = createServiceSupabase();
    const result = await loadBasGrammarOverview(db, resolved.range);
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("BAS grammar overview", error);
    return statisticsJson(
      { error: "语法统计 RPC 请求失败，请稍后重试。" },
      undefined,
      500
    );
  }
}
