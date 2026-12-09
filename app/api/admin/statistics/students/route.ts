import { createServiceSupabase } from "@/lib/supabase/server";
import { searchStatisticsStudents } from "@/lib/adminStatistics/studentSearch.server";
import {
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import { normalizeSearchTerm, parseStatisticsPage } from "@/lib/adminStatistics/query";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const search = normalizeSearchTerm(url.searchParams.get("search"));
  const page = parseStatisticsPage(url.searchParams.get("page"));

  try {
    const db = createServiceSupabase();
    const result = await searchStatisticsStudents(db, { search, page });
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("Admin student search", error);
    return statisticsJson(
      { error: "学生搜索失败，请稍后重试。" },
      undefined,
      500
    );
  }
}
