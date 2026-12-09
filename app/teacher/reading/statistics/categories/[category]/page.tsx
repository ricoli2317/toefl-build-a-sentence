import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ReadingCategoryView } from "@/components/admin/statistics/ReadingCategoryView";
import { AdminOnly } from "@/components/RoleGate";
import { TeacherAppShell } from "@/components/teacher/TeacherAppShell";
import { TeacherCard } from "@/components/teacher/TeacherUI";
import { normalizeSearchTerm } from "@/lib/adminStatistics/query";
import { isStatisticsRangeKind } from "@/lib/adminStatistics/range";
import {
  isReadingCategoryDimension,
  isReadingMaterialTab
} from "@/lib/adminStatistics/reading";
import {
  READING_STATISTICS_HOME_HREF,
  clampPages
} from "@/lib/adminStatistics/readingRoutes";
import type {
  ReadingCategoryDimension,
  ReadingMaterialTab
} from "@/lib/adminStatistics/readingTypes";
import { firstSearchParamValue } from "@/lib/teacherNavigation";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function ReadingCategoryPage({
  params,
  searchParams
}: {
  params: { category: string };
  searchParams?: {
    tab?: string | string[];
    dimension?: string | string[];
    range?: string | string[];
    from?: string | string[];
    to?: string | string[];
    search?: string | string[];
    pages?: string | string[];
    categoryPages?: string | string[];
  };
}) {
  const category = safeDecode(params.category ?? "").trim();
  const rawTab = firstSearchParamValue(searchParams?.tab);
  const rawDimension = firstSearchParamValue(searchParams?.dimension);
  const tab: ReadingMaterialTab | null = isReadingMaterialTab(rawTab) ? rawTab : null;
  const dimension: ReadingCategoryDimension | null =
    isReadingCategoryDimension(rawDimension) ? rawDimension : null;
  const validCombination = Boolean(
    category &&
    tab &&
    dimension &&
    ((tab === "ctw" && dimension === "theme") ||
      (tab === "rdl" && dimension === "material_type") ||
      (tab === "rap" &&
        (dimension === "theme" || dimension === "question_category")))
  );
  const rawRange = firstSearchParamValue(searchParams?.range);
  const rangeKind = isStatisticsRangeKind(rawRange) ? rawRange : "all";
  const pagesRaw = firstSearchParamValue(searchParams?.pages);
  const homePages = /^\d+$/.test(pagesRaw) ? clampPages(Number(pagesRaw)) : 1;
  const categoryPagesRaw = firstSearchParamValue(searchParams?.categoryPages);
  const categoryPages = /^\d+$/.test(categoryPagesRaw)
    ? clampPages(Number(categoryPagesRaw))
    : 1;
  const from = firstSearchParamValue(searchParams?.from) || null;
  const to = firstSearchParamValue(searchParams?.to) || null;
  const homeSearch = normalizeSearchTerm(firstSearchParamValue(searchParams?.search));

  return (
    <AdminOnly>
      <TeacherAppShell
        crumbs={[
          { label: "首页", href: "/teacher/dashboard" },
          { label: "阅读统计", href: READING_STATISTICS_HOME_HREF },
          { label: "分类排行" }
        ]}
        subtitle="查看当前阅读分类下正确率最低的材料或单题；排名先于分页完成。"
        title="阅读分类排行"
        wide
      >
        {!validCombination || !tab || !dimension ? (
          <TeacherCard className="p-6 sm:p-8">
            <p className="text-sm font-semibold text-student-primary">统计口径缺失</p>
            <h2 className="mt-2 text-xl font-bold text-student-text">
              请从阅读统计首页的专项教学分析进入分类排行
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-student-muted">
              分类排行需要明确的来源题型与分类维度。缺失或无效时不会静默选择其他统计口径。
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link className="teacher-button-secondary" href={READING_STATISTICS_HOME_HREF}>
                <ArrowLeft aria-hidden="true" size={16} />
                返回阅读统计
              </Link>
            </div>
          </TeacherCard>
        ) : (
          <ReadingCategoryView
            category={category}
            dimension={dimension}
            homePages={homePages}
            homeSearch={homeSearch}
            initialPages={categoryPages}
            initialRange={{ kind: rangeKind, from, to }}
            key={`${category}|${tab}|${dimension}|${rangeKind}|${from ?? ""}|${to ?? ""}|${homeSearch}|${homePages}|${categoryPages}`}
            tab={tab}
          />
        )}
      </TeacherAppShell>
    </AdminOnly>
  );
}
