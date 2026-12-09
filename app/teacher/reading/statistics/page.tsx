import { ReadingStatisticsHome } from "@/components/admin/statistics/ReadingStatisticsHome";
import { AdminOnly } from "@/components/RoleGate";
import { TeacherAppShell } from "@/components/teacher/TeacherAppShell";
import { normalizeSearchTerm } from "@/lib/adminStatistics/query";
import { isStatisticsRangeKind } from "@/lib/adminStatistics/range";
import { isReadingTab } from "@/lib/adminStatistics/reading";
import { clampPages } from "@/lib/adminStatistics/readingRoutes";
import { firstSearchParamValue } from "@/lib/teacherNavigation";

export default function TeacherReadingStatisticsPage({
  searchParams
}: {
  searchParams?: {
    tab?: string | string[];
    range?: string | string[];
    from?: string | string[];
    to?: string | string[];
    search?: string | string[];
    pages?: string | string[];
  };
}) {
  const rawTab = firstSearchParamValue(searchParams?.tab);
  const tab = isReadingTab(rawTab) ? rawTab : "ctw";
  const rawRange = firstSearchParamValue(searchParams?.range);
  const rangeKind = isStatisticsRangeKind(rawRange) ? rawRange : "all";
  const pagesRaw = firstSearchParamValue(searchParams?.pages);
  const pages = /^\d+$/.test(pagesRaw) ? clampPages(Number(pagesRaw)) : 1;
  const from = firstSearchParamValue(searchParams?.from);
  const to = firstSearchParamValue(searchParams?.to);
  const search = normalizeSearchTerm(firstSearchParamValue(searchParams?.search));

  return (
    <AdminOnly>
      <TeacherAppShell
        crumbs={[{ label: "首页", href: "/teacher/dashboard" }, { label: "阅读统计" }]}
        subtitle="按历史首次完整练习与 Full Set 首次完成查看阅读难度、题库搜索及专项教学分析。"
        title="阅读统计"
        wide
      >
        <ReadingStatisticsHome
          initial={{ tab, rangeKind, from, to, search, pages }}
          key={`${tab}|${rangeKind}|${from}|${to}|${search}|${pages}`}
        />
      </TeacherAppShell>
    </AdminOnly>
  );
}
