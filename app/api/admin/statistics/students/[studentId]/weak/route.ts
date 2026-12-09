import { createServiceSupabase } from "@/lib/supabase/server";
import {
  isMissingStatisticsRpc,
  logStatisticsError,
  requireStatisticsAdmin,
  statisticsJson
} from "@/lib/adminStatistics/http.server";
import {
  MAX_STATISTICS_PAGE_SIZE,
  parseStatisticsPage,
  parseStatisticsPageSize
} from "@/lib/adminStatistics/query";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range";
import {
  isStudentStatisticsId,
  parseStudentWeakFilter,
  STUDENT_WEAK_PAGE_SIZE
} from "@/lib/adminStatistics/studentStatistics";
import { loadStudentWeakItems } from "@/lib/adminStatistics/studentStatistics.server";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: { studentId: string } }
) {
  const auth = await requireStatisticsAdmin(request);
  if (auth.response) return auth.response;

  const studentId = safeDecode(context.params.studentId ?? "").trim();
  if (!isStudentStatisticsId(studentId)) {
    return statisticsJson({ error: "缺少有效的学生标识。" }, undefined, 400);
  }

  const url = new URL(request.url);
  const filter = parseStudentWeakFilter(url.searchParams.get("filter"));
  const page = parseStatisticsPage(url.searchParams.get("page"));
  const pageSize = parseStatisticsPageSize(
    url.searchParams.get("pageSize"),
    STUDENT_WEAK_PAGE_SIZE,
    MAX_STATISTICS_PAGE_SIZE
  );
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
    const result = await loadStudentWeakItems(db, {
      studentId,
      range: resolved.range,
      filter,
      page,
      pageSize
    });
    if (!result) {
      return statisticsJson(
        { error: "未找到统计范围内的有效学生。" },
        undefined,
        404
      );
    }
    return statisticsJson(result, result.timing);
  } catch (error) {
    logStatisticsError("Student weak items", error);
    const missing = isMissingStatisticsRpc(error);
    return statisticsJson(
      {
        error: missing
          ? "学生统计 RPC 尚未部署，请先执行 Phase 6 与 Phase 7 迁移。"
          : "个人薄弱题加载失败，请稍后重试。"
      },
      undefined,
      missing ? 503 : 500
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
