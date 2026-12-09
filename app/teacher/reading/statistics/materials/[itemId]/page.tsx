import { ReadingDetailPlaceholder } from "@/components/admin/statistics/ReadingDetailPlaceholder";
import { ReadingMaterialStatisticsView } from "@/components/admin/statistics/ReadingMaterialStatisticsView";
import { AdminOnly } from "@/components/RoleGate";
import { TeacherAppShell } from "@/components/teacher/TeacherAppShell";
import { normalizeSearchTerm } from "@/lib/adminStatistics/query";
import { isStatisticsRangeKind } from "@/lib/adminStatistics/range";
import {
  isReadingCategoryDimension,
  isReadingMaterialTab
} from "@/lib/adminStatistics/reading";
import { clampPages } from "@/lib/adminStatistics/readingRoutes";
import { firstSearchParamValue } from "@/lib/teacherNavigation";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function ReadingMaterialDetailPage({
  params,
  searchParams
}: {
  params: { itemId: string };
  searchParams?: {
    tab?: string | string[];
    source?: string | string[];
    range?: string | string[];
    from?: string | string[];
    to?: string | string[];
    search?: string | string[];
    pages?: string | string[];
    category?: string | string[];
    dimension?: string | string[];
    categoryPages?: string | string[];
  };
}) {
  const itemId = safeDecode(params.itemId ?? "").trim();
  const rawTab = firstSearchParamValue(searchParams?.tab);
  const tab = isReadingMaterialTab(rawTab) ? rawTab : undefined;
  const rawSource = firstSearchParamValue(searchParams?.source);
  const source = rawSource === "ranking" || rawSource === "category" ? rawSource : undefined;
  const rawDimension = firstSearchParamValue(searchParams?.dimension);
  const dimension = isReadingCategoryDimension(rawDimension) ? rawDimension : null;
  const category = safeDecode(firstSearchParamValue(searchParams?.category)).trim() || undefined;
  const pagesRaw = firstSearchParamValue(searchParams?.pages);
  const pages = /^\d+$/.test(pagesRaw) ? clampPages(Number(pagesRaw)) : 1;
  const categoryPagesRaw = firstSearchParamValue(searchParams?.categoryPages);
  const categoryPages = /^\d+$/.test(categoryPagesRaw)
    ? clampPages(Number(categoryPagesRaw))
    : 1;
  const rawRange = firstSearchParamValue(searchParams?.range);
  const rangeKind = isStatisticsRangeKind(rawRange) ? rawRange : "all";
  const from = firstSearchParamValue(searchParams?.from) || null;
  const to = firstSearchParamValue(searchParams?.to) || null;
  const homeSearch = normalizeSearchTerm(firstSearchParamValue(searchParams?.search));
  const dimensionMatchesTab = Boolean(
    tab &&
    ((tab === "ctw" && dimension === "theme") ||
      (tab === "rdl" && dimension === "material_type") ||
      (tab === "rap" && dimension === "theme"))
  );
  const validContext = Boolean(
    itemId &&
    tab &&
    source &&
    (source === "ranking" || (category && dimensionMatchesTab))
  );

  return (
    <AdminOnly>
      <TeacherAppShell
        crumbs={[
          { label: "首页", href: "/teacher/dashboard" },
          { label: "阅读统计", href: "/teacher/reading/statistics" },
          { label: "材料详情" }
        ]}
        subtitle="查看阅读材料首次练习总览、全部练习规模与材料内单题/填空表现。"
        title="阅读材料统计详情"
        wide
      >
        {validContext && itemId && tab && source ? (
          <ReadingMaterialStatisticsView
            category={category ?? null}
            categoryPages={categoryPages}
            dimension={dimension}
            homePages={pages}
            homeSearch={homeSearch}
            initialRange={{ kind: rangeKind, from, to }}
            itemId={itemId}
            key={`${itemId}|${tab}|${source}|${category ?? ""}|${dimension ?? ""}|${rangeKind}|${from ?? ""}|${to ?? ""}|${homeSearch}|${pages}|${categoryPages}`}
            source={source}
            tab={tab}
          />
        ) : (
          <ReadingDetailPlaceholder
            category={category}
            categoryPages={categoryPages}
            contextDimension={dimension}
            homePages={pages}
            homeSearch={homeSearch}
            itemId={itemId}
            kind="material"
            rangeFrom={from}
            rangeKind={rangeKind}
            rangeTo={to}
            source={source}
            tab={tab}
          />
        )}
      </TeacherAppShell>
    </AdminOnly>
  );
}
