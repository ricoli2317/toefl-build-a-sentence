import { BasStatisticsHome } from "@/components/admin/statistics/BasStatisticsHome";
import { AdminOnly } from "@/components/RoleGate";
import { TeacherAppShell } from "@/components/teacher/TeacherAppShell";
import {
  normalizeSearchTerm
} from "@/lib/adminStatistics/query";
import { isStatisticsRangeKind } from "@/lib/adminStatistics/range";
import { firstSearchParamValue } from "@/lib/teacherNavigation";

export default function TeacherSetsPage({
  searchParams
}: {
  searchParams?: {
    range?: string | string[];
    from?: string | string[];
    to?: string | string[];
    search?: string | string[];
    pages?: string | string[];
  };
}) {
  const rawRange = firstSearchParamValue(searchParams?.range);
  const rangeKind = isStatisticsRangeKind(rawRange) ? rawRange : "all";
  const pagesRaw = firstSearchParamValue(searchParams?.pages);
  const pages = /^\d+$/.test(pagesRaw)
    ? Math.min(Math.max(Number(pagesRaw), 1), 20)
    : 1;
  const from = firstSearchParamValue(searchParams?.from);
  const to = firstSearchParamValue(searchParams?.to);
  const search = normalizeSearchTerm(firstSearchParamValue(searchParams?.search));

  return (
    <AdminOnly>
      <TeacherAppShell
        crumbs={[
          { label: "首页", href: "/teacher/dashboard" },
          { label: "套题统计" }
        ]}
        subtitle="按历史首次完整练习正确率查看 BAS 套题难度、搜索题库并浏览语法专项统计。"
        title="BAS 套题统计"
        wide
      >
        <BasStatisticsHome
          initial={{ rangeKind, from, to, search, pages }}
          key={`${rangeKind}|${from}|${to}|${search}|${pages}`}
        />
      </TeacherAppShell>
    </AdminOnly>
  );
}
