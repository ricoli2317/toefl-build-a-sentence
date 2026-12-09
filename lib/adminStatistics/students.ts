import type { AdminStudentSearchItem } from "./types.ts";

/**
 * Appends a page without allowing a duplicate student to appear twice. The
 * server already orders by full_name then student_id, so the merged list keeps
 * the same stable order.
 */
export function appendUniqueStudents(
  current: AdminStudentSearchItem[],
  next: AdminStudentSearchItem[]
): AdminStudentSearchItem[] {
  const seen = new Set(current.map((student) => student.studentId));
  const appended: AdminStudentSearchItem[] = [];
  for (const student of next) {
    if (seen.has(student.studentId)) continue;
    seen.add(student.studentId);
    appended.push(student);
  }
  return appended.length > 0 ? [...current, ...appended] : current;
}

export function studentPageHasMore(
  page: number,
  pageSize: number,
  total: number
): boolean {
  return Math.max(1, page) * Math.max(1, pageSize) < Math.max(0, total);
}
