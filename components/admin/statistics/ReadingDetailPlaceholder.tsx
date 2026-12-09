import Link from "next/link";
import { ArrowLeft, Compass, Layers3, ListTree } from "lucide-react";
import { TeacherCard } from "@/components/teacher/TeacherUI";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range.ts";
import { READING_TAB_META } from "@/lib/adminStatistics/reading.ts";
import {
  readingCategoryHref,
  readingHomeHref
} from "@/lib/adminStatistics/readingRoutes.ts";
import type {
  ReadingCategoryDimension,
  ReadingTab
} from "@/lib/adminStatistics/readingTypes.ts";
import type { StatisticsRangeKind } from "@/lib/adminStatistics/types.ts";

export function ReadingDetailPlaceholder({
  category,
  categoryPages,
  contextDimension,
  fullSetId,
  homePages,
  homeSearch,
  itemId,
  kind,
  questionId,
  rangeKind,
  rangeFrom,
  rangeTo,
  source,
  tab
}: {
  category?: string;
  categoryPages?: number;
  contextDimension?: ReadingCategoryDimension | null;
  fullSetId?: string;
  homePages?: number;
  homeSearch?: string;
  itemId?: string;
  kind: "material" | "question" | "full-set";
  questionId?: string;
  rangeFrom?: string | null;
  rangeKind: StatisticsRangeKind;
  rangeTo?: string | null;
  source?: "ranking" | "category";
  tab?: ReadingTab;
}) {
  const resolved = resolveStatisticsRange({
    kind: rangeKind,
    from: rangeFrom ?? null,
    to: rangeTo ?? null
  });
  const range = resolved.range;
  const homeTab = tab ?? "ctw";
  const meta = READING_TAB_META[homeTab];
  const validSource = kind === "full-set" || source === "ranking" || source === "category";
  const dimensionMatchesTab =
    (tab === "ctw" && contextDimension === "theme") ||
    (tab === "rdl" && contextDimension === "material_type") ||
    (tab === "rap" && contextDimension === "theme");
  const materialContextValid =
    Boolean(tab) &&
    validSource &&
    (source === "ranking" ||
      (source === "category" && Boolean(category) && dimensionMatchesTab));
  const questionContextValid =
    tab === "rap" &&
    source === "category" &&
    contextDimension === "question_category" &&
    Boolean(category);
  const missingContext =
    kind === "full-set"
      ? false
      : kind === "question"
        ? !questionContextValid
        : !materialContextValid;

  const backHref = source === "category" && category
    ? readingCategoryHref({
        tab: homeTab,
        dimension: contextDimension ?? (homeTab === "rdl" ? "material_type" : homeTab === "rap" ? "theme" : "theme"),
        category,
        range: range
          ? { kind: range.kind, from: range.from, to: range.to }
          : undefined,
        home: { search: homeSearch ?? "", pages: homePages ?? 1 },
        categoryPages
      })
    : readingHomeHref({
        tab: homeTab,
        range: range
          ? { kind: range.kind, from: range.from, to: range.to }
          : undefined,
        search: homeSearch,
        pages: homePages
      });

  if (missingContext) {
    return (
      <TeacherCard className="p-6 sm:p-8">
        <p className="text-sm font-semibold text-student-primary">统计口径缺失</p>
        <h2 className="mt-2 text-xl font-bold text-student-text">
          请从阅读难度排行或分类排行进入详情
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-student-muted">
          阅读材料详情、单题详情和 Full Set 详情需要明确的来源题型与统计上下文。
          页面不会在缺少上下文时静默切换到其他统计口径。
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link className="teacher-button-secondary" href={backHref}>
            <ArrowLeft aria-hidden="true" size={16} />
            返回阅读统计
          </Link>
        </div>
      </TeacherCard>
    );
  }

  const title = kind === "full-set" ? "Full Set 统计详情" : kind === "question" ? "RAP 单题统计详情" : "阅读材料统计详情";
  const identity = kind === "full-set"
    ? fullSetId ?? "—"
    : kind === "question"
      ? `${itemId ?? "—"} / ${questionId ?? "—"}`
      : itemId ?? "—";
  const sourceLabel = kind === "full-set"
    ? "Full Set 难度排行"
    : source === "category"
      ? `分类排行${category ? `：${category}` : ""}`
      : "完整题型难度排行";

  return (
    <div className="reading-theme grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link className="teacher-button-secondary min-h-10 px-3 py-1.5" href={backHref}>
          <ArrowLeft aria-hidden="true" size={16} />
          返回排行榜
        </Link>
        <span className="rounded-full border border-student-border bg-white px-3 py-1.5 text-xs font-semibold text-student-muted">
          {meta.label} · 统计范围：{range?.label ?? "全部时间"}
        </span>
      </div>

      <TeacherCard className="p-6 sm:p-8">
        <p className="text-sm font-semibold text-student-primary">后续阶段开放</p>
        <h2 className="mt-2 text-xl font-bold text-student-text">{title}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-student-muted">
          本阶段只提供稳定的详情导航契约和统计口径占位页，不提前加载材料内容、单题统计或
          Full Set 详细模块。Phase 5 将在同一逻辑身份和返回链路下实现实际详情。
        </p>

        <dl className="mt-6 grid gap-3 rounded-xl border border-student-border bg-student-bg p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold text-student-muted">逻辑身份</dt>
            <dd className="mt-1 break-all font-semibold text-student-text">{identity}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-student-muted">来源统计口径</dt>
            <dd className="mt-1 font-semibold text-student-text">{sourceLabel}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-student-muted">来源题型</dt>
            <dd className="mt-1 font-semibold text-student-text">
              {meta.label} · {meta.name}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-student-muted">返回状态</dt>
            <dd className="mt-1 font-semibold text-student-text">
              搜索词 {homeSearch?.trim() || "无"} · 已加载 {homePages ?? 1} 页
              {source === "category" && categoryPages
                ? ` · 分类已加载 ${categoryPages} 页`
                : ""}
            </dd>
          </div>
        </dl>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <PlaceholderPoint
            icon={Layers3}
            text="材料统计：首次练习、单题表现和错误答案将沿用当前来源口径。"
          />
          <PlaceholderPoint
            icon={ListTree}
            text="单题统计：逻辑材料身份与题目身份组合定位，不使用局部题号。"
          />
          <PlaceholderPoint
            icon={Compass}
            text="Full Set 统计：整套首次完成身份与子题组成绩分别展示，不重复累计。"
          />
        </div>
      </TeacherCard>
    </div>
  );
}

function PlaceholderPoint({
  icon: Icon,
  text
}: {
  icon: typeof Layers3;
  text: string;
}) {
  return (
    <div className="rounded-xl border border-student-border bg-white p-4">
      <Icon aria-hidden="true" className="text-student-primary" size={20} />
      <p className="mt-2 text-xs leading-5 text-student-muted">{text}</p>
    </div>
  );
}
