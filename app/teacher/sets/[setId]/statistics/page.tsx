import { BasSetStatisticsView } from "@/components/admin/statistics/BasSetStatisticsView";
import { AdminOnly } from "@/components/RoleGate";
import { TeacherAppShell } from "@/components/teacher/TeacherAppShell";
import { normalizeSearchTerm } from "@/lib/adminStatistics/query";
import { isStatisticsRangeKind } from "@/lib/adminStatistics/range";
import { BAS_STATISTICS_HOME_HREF } from "@/lib/adminStatistics/routes";
import { firstSearchParamValue } from "@/lib/teacherNavigation";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function BasSetStatisticsPage({
  params,
  searchParams
}: {
  params: { setId: string };
  searchParams?: {
    range?: string | string[];
    from?: string | string[];
    to?: string | string[];
    back?: string | string[];
    search?: string | string[];
    pages?: string | string[];
  };
}) {
  const itemId = safeDecode(params.setId ?? "").trim();
  const rawRange = firstSearchParamValue(searchParams?.range);
  const rangeKind = isStatisticsRangeKind(rawRange) ? rawRange : "all";
  const pagesRaw = firstSearchParamValue(searchParams?.pages);
  const pages = /^\d+$/.test(pagesRaw)
    ? Math.min(Math.max(Number(pagesRaw), 1), 20)
    : 1;
  const homeReturn =
    firstSearchParamValue(searchParams?.back) === "home"
      ? {
          search: normalizeSearchTerm(
            firstSearchParamValue(searchParams?.search)
          ),
          pages
        }
      : null;
  const from = firstSearchParamValue(searchParams?.from) || null;
  const to = firstSearchParamValue(searchParams?.to) || null;

  return (
    <AdminOnly>
      <TeacherAppShell
        crumbs={[
          { label: "首页", href: "/teacher/dashboard" },
          { label: "套题统计", href: BAS_STATISTICS_HOME_HREF },
          { label: "套题详情" }
        ]}
        subtitle="查看该套题的首次练习总览、单题表现与错误答案入口。"
        title="套题详情"
        wide
      >
        <BasSetStatisticsView
          homeReturn={homeReturn}
          initialRange={{ kind: rangeKind, from, to }}
          itemId={itemId}
          key={`${itemId}|${rangeKind}|${from ?? ""}|${to ?? ""}|${homeReturn?.search ?? ""}|${pages}`}
        />
      </TeacherAppShell>
    </AdminOnly>
  );
}
