import { ReadingDetailPlaceholder } from "@/components/admin/statistics/ReadingDetailPlaceholder";
import { ReadingQuestionStatisticsView } from "@/components/admin/statistics/ReadingQuestionStatisticsView";
import { AdminOnly } from "@/components/RoleGate";
import { TeacherAppShell } from "@/components/teacher/TeacherAppShell";
import { normalizeSearchTerm } from "@/lib/adminStatistics/query";
import { isStatisticsRangeKind } from "@/lib/adminStatistics/range";
import {
  isReadingCategoryDimension,
  isReadingMaterialTab
} from "@/lib/adminStatistics/reading";
import { clampPages } from "@/lib/adminStatistics/readingRoutes";
import type { ReadingDetailContext } from "@/lib/adminStatistics/readingTypes";
import { firstSearchParamValue } from "@/lib/teacherNavigation";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function ReadingQuestionDetailPage({
  params,
  searchParams
}: {
  params: { itemId: string; questionId: string };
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
  const questionId = safeDecode(params.questionId ?? "").trim();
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
  const dimensionMatchesMaterial = Boolean(
    tab &&
    ((tab === "ctw" && dimension === "theme") ||
      (tab === "rdl" && dimension === "material_type") ||
      (tab === "rap" && dimension === "theme"))
  );
  const context: ReadingDetailContext | null = !tab || !source || !questionId
    ? null
    : tab === "rap" &&
        source === "category" &&
        dimension === "question_category" &&
        category
      ? "rap-category"
      : source === "ranking" ||
          (source === "category" && category && dimensionMatchesMaterial)
        ? "material"
        : null;

  return (
    <AdminOnly>
      <TeacherAppShell
        crumbs={[
          { label: "首页", href: "/teacher/dashboard" },
          { label: "阅读统计", href: "/teacher/reading/statistics" },
          { label: "单题详情" }
        ]}
        subtitle="查看阅读单题原貌、统计口径与常见错误答案。"
        title="阅读单题统计详情"
        wide
      >
        {context && itemId && tab && source ? (
          <ReadingQuestionStatisticsView
            category={category ?? null}
            categoryPages={categoryPages}
            context={context}
            dimension={dimension}
            homePages={pages}
            homeSearch={homeSearch}
            initialRange={{ kind: rangeKind, from, to }}
            itemId={itemId}
            key={`${itemId}|${questionId}|${tab}|${context}|${category ?? ""}|${dimension ?? ""}|${rangeKind}|${from ?? ""}|${to ?? ""}|${homeSearch}|${pages}|${categoryPages}`}
            pointIdentity={questionId}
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
            kind="question"
            questionId={questionId}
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
