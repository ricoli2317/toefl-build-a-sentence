import { ReadingDetailPlaceholder } from "@/components/admin/statistics/ReadingDetailPlaceholder";
import { ReadingFullSetStatisticsView } from "@/components/admin/statistics/ReadingFullSetStatisticsView";
import { AdminOnly } from "@/components/RoleGate";
import { TeacherAppShell } from "@/components/teacher/TeacherAppShell";
import { normalizeSearchTerm } from "@/lib/adminStatistics/query";
import { isStatisticsRangeKind } from "@/lib/adminStatistics/range";
import { clampPages } from "@/lib/adminStatistics/readingRoutes";
import { firstSearchParamValue } from "@/lib/teacherNavigation";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function ReadingFullSetDetailPage({
  params,
  searchParams
}: {
  params: { fullSetId: string };
  searchParams?: {
    range?: string | string[];
    from?: string | string[];
    to?: string | string[];
    search?: string | string[];
    pages?: string | string[];
  };
}) {
  const fullSetId = safeDecode(params.fullSetId ?? "").trim();
  const pagesRaw = firstSearchParamValue(searchParams?.pages);
  const pages = /^\d+$/.test(pagesRaw) ? clampPages(Number(pagesRaw)) : 1;
  const rawRange = firstSearchParamValue(searchParams?.range);
  const rangeKind = isStatisticsRangeKind(rawRange) ? rawRange : "all";
  const from = firstSearchParamValue(searchParams?.from) || null;
  const to = firstSearchParamValue(searchParams?.to) || null;
  const homeSearch = normalizeSearchTerm(firstSearchParamValue(searchParams?.search));

  return (
    <AdminOnly>
      <TeacherAppShell
        crumbs={[
          { label: "首页", href: "/teacher/dashboard" },
          { label: "阅读统计", href: "/teacher/reading/statistics" },
          { label: "Full Set 详情" }
        ]}
        subtitle="查看整套首次完成表现、子题型汇总与 Module 1 / Module 2 题组表现。"
        title="Full Set 统计详情"
        wide
      >
        {fullSetId ? (
          <ReadingFullSetStatisticsView
            fullSetId={fullSetId}
            homePages={pages}
            homeSearch={homeSearch}
            initialRange={{ kind: rangeKind, from, to }}
            key={`${fullSetId}|${rangeKind}|${from ?? ""}|${to ?? ""}|${homeSearch}|${pages}`}
          />
        ) : (
          <ReadingDetailPlaceholder
            fullSetId={fullSetId}
            homePages={pages}
            homeSearch={homeSearch}
            kind="full-set"
            rangeFrom={from}
            rangeKind={rangeKind}
            rangeTo={to}
            source="ranking"
            tab="full-set"
          />
        )}
      </TeacherAppShell>
    </AdminOnly>
  );
}
