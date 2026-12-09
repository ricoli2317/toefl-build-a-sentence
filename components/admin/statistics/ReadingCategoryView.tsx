"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import {
  TeacherAccuracyBar,
  TeacherCard,
  TeacherSectionTitle
} from "@/components/teacher/TeacherUI";
import {
  fetchAdminStatistics,
  isAbortError,
  statisticsErrorText
} from "@/lib/adminStatistics/client.ts";
import { formatCount, formatIsoDate } from "@/lib/adminStatistics/format.ts";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range.ts";
import {
  READING_MIN_STUDENTS,
  READING_TAB_META,
  readingMaterialTypeInstruction
} from "@/lib/adminStatistics/reading.ts";
import type {
  ReadingCategoryDetailResponse,
  ReadingCategoryDimension,
  ReadingCategoryRankingItem,
  ReadingMaterialTab,
  ReadingQuestionRankingItem
} from "@/lib/adminStatistics/readingTypes.ts";
import {
  readingCategoryApiPath,
  readingCategoryHref,
  readingHomeHref,
  readingMaterialDetailHref,
  readingQuestionDetailHref
} from "@/lib/adminStatistics/readingRoutes.ts";
import type {
  StatisticsRange,
  StatisticsRangeKind
} from "@/lib/adminStatistics/types.ts";
import {
  AccuracyDisplay,
  EmptyPanel,
  GrammarSampleStateBadge,
  PanelError,
  RankBadge,
  StatisticsSkeletonRows
} from "./BasStatisticsUI";
import { ReadingCountMetric } from "./ReadingStatisticsUI";

const ALL_TIME: StatisticsRange = {
  kind: "all",
  from: null,
  to: null,
  label: "全部时间"
};

export function ReadingCategoryView({
  category,
  homePages,
  homeSearch,
  initialPages,
  initialRange,
  tab,
  dimension
}: {
  category: string;
  homePages: number;
  homeSearch: string;
  initialPages?: number;
  initialRange: {
    kind: StatisticsRangeKind;
    from: string | null;
    to: string | null;
  };
  tab: ReadingMaterialTab;
  dimension: ReadingCategoryDimension;
}) {
  const resolved = useMemo(
    () => resolveStatisticsRange({
      kind: initialRange.kind,
      from: initialRange.from,
      to: initialRange.to
    }),
    [initialRange.kind, initialRange.from, initialRange.to]
  );
  const range = resolved.range ?? ALL_TIME;
  const resolvedRange = resolved.range;
  const rangeError = resolved.error;
  const [data, setData] = useState<ReadingCategoryDetailResponse | null>(null);
  const [items, setItems] = useState<ReadingCategoryDetailResponse["items"]>([]);
  const [page, setPage] = useState(() =>
    Math.min(Math.max(Math.round(initialPages ?? 1), 1), 20)
  );
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const requestId = useRef(0);
  const loadMoreController = useRef<AbortController | null>(null);

  useEffect(() => {
    const id = ++requestId.current;
    loadMoreController.current?.abort();
    loadMoreController.current = null;
    const controller = new AbortController();
    const restorePages = Math.min(Math.max(Math.round(initialPages ?? 1), 1), 20);
    if (!resolvedRange) {
      setLoading(false);
      setData(null);
      setItems([]);
      setError(rangeError ?? "统计时间范围无效。");
      return;
    }
    setLoading(true);
    setLoadingMore(false);
    setError("");
    setLoadMoreError("");
    setData(null);
    setItems([]);

    fetchAdminStatistics<ReadingCategoryDetailResponse>(
      readingCategoryApiPath({
        tab,
        dimension,
        category,
        range,
        page: 1,
        pageSize: restorePages * 10
      }),
      controller.signal
    )
      .then((payload) => {
        if (requestId.current !== id) return;
        setData(payload);
        setItems(payload.items);
        setPage(restorePages);
        setTotal(payload.total);
        setHasMore(payload.hasMore);
      })
      .catch((loadError) => {
        if (requestId.current !== id || isAbortError(loadError)) return;
        setError(statisticsErrorText(loadError, "阅读分类排行加载失败，请稍后重试。"));
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [tab, dimension, category, range, resolvedRange, rangeError, initialPages, reloadToken]);

  async function loadMore() {
    if (loading || loadingMore || !hasMore) return;
    const id = ++requestId.current;
    loadMoreController.current?.abort();
    const controller = new AbortController();
    loadMoreController.current = controller;
    setLoadingMore(true);
    setLoadMoreError("");

    try {
      const payload = await fetchAdminStatistics<ReadingCategoryDetailResponse>(
        readingCategoryApiPath({
          tab,
          dimension,
          category,
          range: data?.range ?? range,
          page: page + 1
        }),
        controller.signal
      );
      if (requestId.current !== id) return;
      if (data?.kind === "material-category" && payload.kind === "material-category") {
        const seen = new Set((items as ReadingCategoryRankingItem[]).map((item) => item.itemId));
        setItems([
          ...(items as ReadingCategoryRankingItem[]),
          ...payload.items.filter((item) => !seen.has(item.itemId))
        ]);
        setData({ ...payload, category: data.category ?? payload.category });
      } else if (data?.kind === "question-category" && payload.kind === "question-category") {
        const seen = new Set(
          (items as ReadingQuestionRankingItem[]).map((item) => `${item.itemId}|${item.questionId}`)
        );
        setItems([
          ...(items as ReadingQuestionRankingItem[]),
          ...payload.items.filter((item) => !seen.has(`${item.itemId}|${item.questionId}`))
        ]);
        setData({ ...payload, category: data.category ?? payload.category });
      } else {
        setData(payload);
      }
      setPage(payload.page);
      setTotal(payload.total);
      setHasMore(payload.hasMore);
    } catch (loadError) {
      if (requestId.current !== id || isAbortError(loadError)) return;
      setLoadMoreError(statisticsErrorText(loadError, "加载更多失败，请稍后重试。"));
    } finally {
      if (requestId.current === id) setLoadingMore(false);
    }
  }

  const meta = READING_TAB_META[tab];
  const dimensionLabel = dimension === "material_type"
    ? "材料类型"
    : dimension === "question_category"
      ? "题型分类"
      : "主题分类";
  const homeHref = readingHomeHref({
    tab,
    range,
    search: homeSearch,
    pages: homePages
  });
  const currentCategoryPages = Math.max(1, page);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const suffix = `/categories/${encodeURIComponent(category)}`;
    if (!window.location.pathname.endsWith(suffix)) return;
    const href = readingCategoryHref({
      tab,
      dimension,
      category,
      range,
      home: { search: homeSearch, pages: homePages },
      categoryPages: currentCategoryPages
    });
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== href) window.history.replaceState(null, "", href);
  }, [
    tab,
    dimension,
    category,
    range,
    homeSearch,
    homePages,
    currentCategoryPages
  ]);
  const summary = data && data.category
    ? data.kind === "question-category"
      ? {
          kind: "question" as const,
          rank: data.category.rank,
          accuracy: data.category.accuracy,
          studentCount: data.category.studentCount,
          bankCount: data.category.bankQuestionCount,
          sampledCount: data.category.sampledQuestionCount,
          sampleLabel: `${formatCount(data.category.validAnswers)} 次有效作答`,
          sampleState: data.category.sampleState
        }
      : {
          kind: "material" as const,
          rank: data.category.rank,
          accuracy: data.category.accuracy,
          studentCount: data.category.studentCount,
          bankCount: data.category.bankItemCount,
          sampledCount: data.category.sampledItemCount,
          sampleLabel: `${formatCount(data.category.firstAttemptCount)} 份首次有效样本`,
          sampleState: data.category.sampleState
        }
    : null;
  const instruction = dimension === "material_type"
    ? readingMaterialTypeInstruction(category)
    : null;

  return (
    <div className="reading-theme grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          className="teacher-button-secondary min-h-10 px-3 py-1.5"
          href={homeHref}
        >
          <ArrowLeft aria-hidden="true" size={16} />
          返回阅读统计
        </Link>
        <span className="rounded-full border border-student-border bg-white px-3 py-1.5 text-xs font-semibold text-student-muted">
          {meta.label} · {dimensionLabel} · 统计范围：{range.label}
        </span>
      </div>

      <TeacherCard className="overflow-hidden p-0">
        <div className="border-b border-student-border px-4 py-4 sm:px-5">
          <p className="text-xs font-semibold text-student-primary">{meta.label} · {dimensionLabel}</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <TeacherSectionTitle>{category}</TeacherSectionTitle>
            {summary?.sampleState === "insufficient" ? (
              <GrammarSampleStateBadge
                minStudents={READING_MIN_STUDENTS}
                state="insufficient"
                studentCount={summary.studentCount}
              />
            ) : null}
          </div>
          {instruction ? (
            <p className="mt-1 text-xs text-student-muted">{instruction}</p>
          ) : null}
          <p className="mt-2 max-w-3xl text-xs leading-5 text-student-muted">
            {data?.kind === "question-category"
              ? "按单题有效作答统计；纳入符合条件的历史首次完整材料作答及 RAP 题型专项作答，排除错题订正。至少 5 名独立有效学生才进入排名。"
              : "排名单位为完整阅读材料；每名学生只取该材料历史首次完整练习，至少 5 名首次有效学生才进入排名。"}
          </p>
        </div>

        {summary ? (
          <div className="grid gap-4 border-b border-student-border bg-student-bg/60 px-4 py-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] sm:px-5">
            <div>
              <p className="text-[11px] font-semibold text-student-muted">
                {summary.kind === "question" ? "分类合并正确率" : "分类首次练习合并正确率"}
              </p>
              <div className="mt-2 max-w-sm">
                <AccuracyDisplay
                  accuracy={summary.accuracy}
                  sampleLabel={summary.sampleLabel}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ReadingCountMetric
                label="独立有效学生"
                value={`${formatCount(summary.studentCount)} 人`}
              />
              <ReadingCountMetric
                label="分类排名"
                value={summary.rank === null ? "未参与" : `#${summary.rank}`}
              />
              <ReadingCountMetric
                label={summary.kind === "question" ? "题库题目" : "题库材料"}
                value={formatCount(summary.bankCount)}
              />
              <ReadingCountMetric
                label={summary.kind === "question" ? "已练习题目" : "已练习材料"}
                value={formatCount(summary.sampledCount)}
              />
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-student-border px-4 py-3 sm:px-5">
          <p className="text-xs font-semibold text-student-muted">
            {data?.kind === "question-category" ? "单题难度排行" : "材料难度排行"}
          </p>
          <span className="text-xs text-student-muted tabular-nums">
            已显示 {formatCount(items.length)} / {formatCount(total)}
          </span>
        </div>

        {error ? (
          <div className="p-4 sm:p-5">
            <PanelError text={error} onRetry={() => setReloadToken((value) => value + 1)} />
          </div>
        ) : null}

        {loading && !error ? (
          <div className="p-4 sm:p-5">
            <StatisticsSkeletonRows rows={6} />
          </div>
        ) : null}

        {!loading && !error && items.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyPanel text="该分类当前范围内暂无可参与排名的题目。至少需要 5 名独立有效学生。" />
          </div>
        ) : null}

        {!loading && !error && items.length > 0 ? (
          <div className="p-3 sm:p-4">
            <ol className="grid list-none gap-2.5">
              {data?.kind === "question-category"
                ? (items as ReadingQuestionRankingItem[]).map((item) => (
                    <QuestionRankingRow
                      category={category}
                      categoryPages={currentCategoryPages}
                      dimension={dimension}
                      homePages={homePages}
                      homeSearch={homeSearch}
                      item={item}
                      key={`${item.itemId}|${item.questionId}`}
                      range={range}
                      tab={tab}
                    />
                  ))
                : (items as ReadingCategoryRankingItem[]).map((item) => (
                    <CategoryMaterialRow
                      category={category}
                      categoryPages={currentCategoryPages}
                      dimension={dimension}
                      homePages={homePages}
                      homeSearch={homeSearch}
                      item={item}
                      key={item.itemId}
                      range={range}
                      tab={tab}
                    />
                  ))}
            </ol>

            {loadMoreError ? (
              <div className="mt-4">
                <PanelError text={loadMoreError} onRetry={() => void loadMore()} />
              </div>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-student-muted">
                {hasMore ? "按排名稳定追加，每次 10 条。" : "已显示全部参与排名的题目。"}
              </p>
              {hasMore ? (
                <button
                  className="teacher-button-secondary"
                  disabled={loadingMore || loading}
                  onClick={() => void loadMore()}
                  type="button"
                >
                  {loadingMore ? <Loader2 aria-hidden="true" className="animate-spin" size={16} /> : null}
                  {loadingMore ? "正在加载" : "加载更多（10 条）"}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </TeacherCard>
    </div>
  );
}

function CategoryMaterialRow({
  category,
  categoryPages,
  dimension,
  homePages,
  homeSearch,
  item,
  range,
  tab
}: {
  category: string;
  categoryPages: number;
  dimension: ReadingCategoryDimension;
  homePages: number;
  homeSearch: string;
  item: ReadingCategoryRankingItem;
  range: StatisticsRange;
  tab: ReadingMaterialTab;
}) {
  const href = readingMaterialDetailHref(item.itemId, {
    tab,
    range,
    source: "category",
    home: { search: homeSearch, pages: homePages },
    category,
    dimension,
    categoryPages
  });
  return (
    <li>
      <article className="grid gap-2.5 rounded-xl border border-student-border bg-white p-3 transition hover:border-student-primary-border hover:shadow-[0_5px_18px_rgba(52,127,220,0.07)] xl:grid-cols-[52px_minmax(0,1fr)_130px_210px_84px] xl:items-center xl:gap-3 xl:p-3.5">
        <div className="flex items-start justify-between gap-3 xl:hidden">
          <div className="flex min-w-0 items-start gap-2.5">
            <RankBadge rank={item.rank} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-student-text" title={item.title}>
                {item.title}
              </p>
              <p className="mt-0.5 text-[11px] text-student-muted">
                编号 {item.displayNumber} · 首次出现 {formatIsoDate(item.firstSeenDate)}
              </p>
            </div>
          </div>
          <Link
            aria-label={`查看${item.title}详情`}
            className="inline-flex min-h-8 shrink-0 items-center gap-0.5 text-xs font-semibold text-student-primary hover:underline"
            href={href}
          >
            详情
            <ArrowRight aria-hidden="true" size={13} />
          </Link>
        </div>
        <div className="hidden xl:block"><RankBadge rank={item.rank} /></div>
        <div className="hidden min-w-0 xl:block">
          <p className="truncate text-sm font-bold text-student-text" title={item.title}>
            {item.title}
          </p>
          <p className="mt-1 text-xs text-student-muted">编号 {item.displayNumber}</p>
        </div>
        <div className="hidden xl:block">
          <p className="text-sm font-semibold tabular-nums text-student-text">
            {formatIsoDate(item.firstSeenDate)}
          </p>
          <p className="mt-0.5 text-[11px] text-student-muted">首次出现日期</p>
        </div>
        <div className="hidden xl:block">
          <AccuracyDisplay
            accuracy={item.firstAccuracy}
            sampleLabel={`${formatCount(item.firstValidStudents)} 人首次有效`}
          />
        </div>
        <div className="flex items-center gap-2 xl:hidden">
          <span className="shrink-0 text-[10px] font-medium text-student-muted">首次正确率</span>
          <span className="min-w-0 flex-1">
            {item.firstAccuracy !== null ? (
              <TeacherAccuracyBar value={item.firstAccuracy} />
            ) : (
              <span className="text-xs font-semibold text-student-muted">—</span>
            )}
          </span>
          <span className="shrink-0 text-[10px] font-medium text-student-muted">
            {formatCount(item.firstValidStudents)} 人
          </span>
        </div>
        <Link
          aria-label={`查看${item.title}详情`}
          className="hidden min-h-9 items-center justify-end gap-1 text-sm font-semibold text-student-primary hover:underline xl:inline-flex xl:justify-self-end"
          href={href}
        >
          查看详情
          <ArrowRight aria-hidden="true" size={15} />
        </Link>
      </article>
    </li>
  );
}

function QuestionRankingRow({
  category,
  categoryPages,
  dimension,
  homePages,
  homeSearch,
  item,
  range,
  tab
}: {
  category: string;
  categoryPages: number;
  dimension: ReadingCategoryDimension;
  homePages: number;
  homeSearch: string;
  item: ReadingQuestionRankingItem;
  range: StatisticsRange;
  tab: ReadingMaterialTab;
}) {
  const href = readingQuestionDetailHref(item.itemId, item.pointIdentity, {
    tab,
    range,
    source: "category",
    home: { search: homeSearch, pages: homePages },
    category,
    dimension,
    categoryPages
  });
  return (
    <li>
      <article className="grid gap-2.5 rounded-xl border border-student-border bg-white p-3 transition hover:border-student-primary-border hover:shadow-[0_5px_18px_rgba(52,127,220,0.07)] xl:grid-cols-[52px_minmax(0,1fr)_210px_84px] xl:items-center xl:gap-3 xl:p-3.5">
        <div className="flex items-start justify-between gap-3 xl:hidden">
          <div className="flex min-w-0 items-start gap-2.5">
            <RankBadge rank={item.rank} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-student-text" title={item.prompt}>
                {item.prompt || "题目内容不可用"}
              </p>
              <p className="mt-0.5 text-[11px] text-student-muted">
                编号 {item.displayNumber} · 第 {item.questionOrder} 题 · 有效学生 {formatCount(item.studentCount)} 人
              </p>
            </div>
          </div>
          <Link
            aria-label={`查看${item.itemTitle}第${item.questionOrder}题详情`}
            className="inline-flex min-h-8 shrink-0 items-center gap-0.5 text-xs font-semibold text-student-primary hover:underline"
            href={href}
          >
            详情
            <ArrowRight aria-hidden="true" size={13} />
          </Link>
        </div>
        <div className="hidden xl:block"><RankBadge rank={item.rank} /></div>
        <div className="hidden min-w-0 xl:block">
          <p className="line-clamp-2 text-sm font-semibold leading-5 text-student-text" title={item.prompt}>
            {item.prompt || "题目内容不可用"}
          </p>
          <p className="mt-1 text-xs text-student-muted">
            题目 {item.displayNumber} · 第 {item.questionOrder} 题 · {item.itemTitle}
          </p>
        </div>
        <div className="hidden xl:block">
          <AccuracyDisplay
            accuracy={item.accuracy}
            sampleLabel={`${formatCount(item.validAnswers)} 次有效作答 · ${formatCount(item.studentCount)} 人`}
          />
        </div>
        <div className="flex items-center gap-2 xl:hidden">
          <span className="shrink-0 text-[10px] font-medium text-student-muted">正确率</span>
          <span className="min-w-0 flex-1">
            {item.accuracy !== null ? (
              <TeacherAccuracyBar value={item.accuracy} />
            ) : (
              <span className="text-xs font-semibold text-student-muted">—</span>
            )}
          </span>
          <span className="shrink-0 text-[10px] font-medium text-student-muted">
            {formatCount(item.validAnswers)} 次
          </span>
        </div>
        <Link
          aria-label={`查看${item.itemTitle}第${item.questionOrder}题详情`}
          className="hidden min-h-9 items-center justify-end gap-1 text-sm font-semibold text-student-primary hover:underline xl:inline-flex xl:justify-self-end"
          href={href}
        >
          查看详情
          <ArrowRight aria-hidden="true" size={15} />
        </Link>
      </article>
    </li>
  );
}
