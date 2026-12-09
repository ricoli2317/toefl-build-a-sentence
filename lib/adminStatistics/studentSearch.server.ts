import type { SupabaseClient } from "@supabase/supabase-js";
import { escapeLikePattern, normalizeSearchTerm, roundMilliseconds } from "./query.ts";
import type { AdminStudentSearchResponse } from "./types.ts";

export const ADMIN_STUDENT_SEARCH_PAGE_SIZE = 8;

type StudentRow = {
  student_id: string;
  full_name: string | null;
  email: string | null;
  created_at: string | null;
};

/**
 * Student search is limited to the Phase 1 formal statistics scope view, which
 * excludes Admin, Teacher, inactive students and centrally excluded test
 * accounts. The query is server-side and paged.
 */
export async function searchStatisticsStudents(
  db: SupabaseClient,
  input: { search: string; page: number }
): Promise<AdminStudentSearchResponse> {
  const totalStart = now();
  const search = normalizeSearchTerm(input.search);
  if (!search) {
    return {
      search: "",
      page: 1,
      pageSize: ADMIN_STUDENT_SEARCH_PAGE_SIZE,
      total: 0,
      hasMore: false,
      items: [],
      timing: { metadataMs: 0, rpcMs: 0, totalMs: roundMilliseconds(now() - totalStart) }
    };
  }

  const from = (Math.max(1, input.page) - 1) * ADMIN_STUDENT_SEARCH_PAGE_SIZE;
  const rpcStart = now();
  const { data, error, count } = await db
    .from("admin_statistics_students")
    .select("student_id,full_name,email,created_at", { count: "exact" })
    .ilike("full_name", `%${escapeLikePattern(search)}%`)
    .order("full_name", { ascending: true })
    .order("student_id", { ascending: true })
    .range(from, from + ADMIN_STUDENT_SEARCH_PAGE_SIZE - 1);
  if (error) throw new Error(`admin_statistics_students: ${error.message}`);
  const rpcMs = roundMilliseconds(now() - rpcStart);

  const total = typeof count === "number" ? count : 0;
  const items = ((data ?? []) as StudentRow[]).map((row) => ({
    studentId: String(row.student_id),
    displayName: row.full_name?.trim() || row.email?.trim() || "未命名学生",
    account: row.email,
    createdAt: row.created_at
  }));

  return {
    search,
    page: Math.max(1, input.page),
    pageSize: ADMIN_STUDENT_SEARCH_PAGE_SIZE,
    total,
    hasMore: Math.max(1, input.page) * ADMIN_STUDENT_SEARCH_PAGE_SIZE < total,
    items,
    timing: {
      metadataMs: 0,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
