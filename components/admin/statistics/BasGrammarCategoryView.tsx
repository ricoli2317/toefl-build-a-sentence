"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { TeacherCard, TeacherSectionTitle } from "@/components/teacher/TeacherUI";
import {
  fetchAdminStatistics,
  isAbortError,
  rangeQueryString,
  statisticsErrorText
} from "@/lib/adminStatistics/client.ts";
import {
  formatCount,
  formatPercent
} from "@/lib/adminStatistics/format.ts";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range.ts";
import {
  basQuestionStatisticsHref,
  basStatisticsHomeHref
} from "@/lib/adminStatistics/routes.ts";
import type {
  BasGrammarCategoryResponse,
  BasGrammarQuestionItem,
  StatisticsRange,
  StatisticsRangeKind
} from "@/lib/adminStatistics/types.ts";
import {
  AccuracyDisplay,
  EmptyPanel,
  PanelError,
  RankBadge,
  StatisticsSkeletonRows
} from "./BasStatisticsUI";

const ALL_TIME: StatisticsRange = {
  kind: "all",
  from: null,
  to: null,
  label: "全部时间"
};

export function BasGrammarCategoryView({
  category,
  initialRange
}: {
  category: string;
  initialRange: {
    kind: StatisticsRangeKind;
    from: string | null;
    to: string | null;
  };
}) {
  const { kind: initialKind, from: initialFrom, to: initialTo } = initialRange;
  const resolved = useMemo(
    () => resolveStatisticsRange({ kind: initialKind, from: initialFrom, to: initialTo }),
    [initialKind, initialFrom, initialTo]
  );
  const range = resolved.range ?? ALL_TIME;
  const [data, setData] = useState<BasGrammarCategoryResponse | null>(null);
  const [items, setItems] = useState<BasGrammarQuestionItem[]>([]);
  const [page, setPage] = useState(1);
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
    setLoading(true);
    setLoadingMore(false);
    setError("");
    setLoadMoreError("");

    const params = new URLSearchParams(rangeQueryString(range));
    params.set("page", "1");

    fetchAdminStatistics<BasGrammarCategoryResponse>(
      `/api/admin/statistics/bas/grammar/${encodeURIComponent(category)}?${params.toString()}`,
      controller.signal
    )
      .then((payload) => {
        if (requestId.current !== id) return;
        setData(payload);
        setItems(payload.questions);
        setPage(payload.page);
        setTotal(payload.total);
        setHasMore(payload.hasMore);
      })
      .catch((loadError) => {
        if (requestId.current !== id || isAbortError(loadError)) return;
        setError(statisticsErrorText(loadError, "语法分类排行加载失败，请稍后重试。"));
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [category, range, reloadToken]);

  async function loadMore() {
    if (loading || loadingMore || !hasMore) return;
    const id = ++requestId.current;
    loadMoreController.current?.abort();
    const controller = new AbortController();
    loadMoreController.current = controller;
    setLoadingMore(true);
    setLoadMoreError("");

    const params = new URLSearchParams(rangeQueryString(data?.range ?? range));
    params.set("page", String(page + 1));

    try {
      const payload = await fetchAdminStatistics<BasGrammarCategoryResponse>(
        `/api/admin/statistics/bas/grammar/${encodeURIComponent(category)}?${params.toString()}`,
        controller.signal
      );
      if (requestId.current !== id) return;
      setItems((current) => {
        const seen = new Set(current.map((item) => `${item.itemId}|${item.questionIdentity}`));
        return [
          ...current,
          ...payload.questions.filter((item) =>
            !seen.has(`${item.itemId}|${item.questionIdentity}`)
          )
        ];
      });
      setData((current) =>
        current ? { ...payload, category: current.category } : payload
      );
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

  const categorySummary = data?.category;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-student-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
          href={basStatisticsHomeHref({ range: data?.range ?? range })}
        >
          <ArrowLeft aria-hidden="true" size={16} />
          返回 BAS 统计
        </Link>
        <span className="rounded-full border border-student-border bg-white px-3 py-1.5 text-xs font-semibold text-student-muted">
          统计范围：{data?.range.label ?? range.label}
        </span>
      </div>

      <TeacherCard className="overflow-hidden p-0">
        <div className="border-b border-student-border px-4 py-5 sm:px-6">
          <p className="text-sm font-semibold text-student-primary">语法分类单题排行</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-student-text">
            {category}
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-student-muted">
            按该语法点对应题目的单题作答正确率升序排列，不使用整卷正确率。仅有效学生 ≥ {data?.minStudents ?? 5} 人的题目参与排名；点击题目可查看同口径的单题详情与常见错误答案。
          </p>
          {categorySummary ? (
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-student-muted">
              <span className="inline-flex items-center gap-2">
                分类排名 <RankBadge label="分类排名" rank={categorySummary.rank} />
              </span>
              <span title="当前范围内该分类的有效独立学生人数">
                有效学生 {formatCount(categorySummary.studentCount)} 人
              </span>
              <span>有效作答 {formatCount(categorySummary.validAnswers)} 次</span>
              <span>分类正确率 {formatPercent(categorySummary.accuracy)}</span>
              <span>覆盖 {formatCount(categorySummary.itemCount)} 套 · {formatCount(categorySummary.questionCount)} 道题</span>
            </div>
          ) : null}
        </div>

        <div className="p-4 sm:p-5">
          {error ? (
            <PanelError text={error} onRetry={() => setReloadToken((value) => value + 1)} />
          ) : loading && items.length === 0 ? (
            <StatisticsSkeletonRows rows={6} />
          ) : items.length === 0 ? (
            <EmptyPanel text={`该分类下暂无可排名的题目（有效学生 ≥ ${data?.minStudents ?? 5} 人）。`} />
          ) : (
            <>
              <div
                aria-hidden="true"
                className="hidden gap-3 px-3.5 pb-2 text-[11px] font-semibold text-student-muted sm:grid sm:grid-cols-[52px_minmax(0,1fr)_210px]"
              >
                <span>排名</span>
                <span>题目</span>
                <span>正确率</span>
              </div>
              <ol className={`grid list-none gap-2.5 transition-opacity ${loading ? "opacity-60" : "opacity-100"}`}>
                {items.map((item) => (
                  <GrammarQuestionRow
                    category={category}
                    item={item}
                    key={`${item.itemId}|${item.questionIdentity}`}
                    range={data?.range ?? range}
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
                  {hasMore
                    ? `还有 ${formatCount(Math.max(0, total - items.length))} 道未加载`
                    : items.length > 0
                      ? "已显示全部可排名题目"
                      : ""}
                </p>
                {hasMore ? (
                  <button
                    className="teacher-button-secondary"
                    disabled={loadingMore || loading}
                    onClick={() => void loadMore()}
                    type="button"
                  >
                    {loadingMore ? <Loader2 aria-hidden="true" className="animate-spin" size={16} /> : null}
                    {loadingMore ? "正在加载" : "加载更多（10 题）"}
                  </button>
                ) : null}
              </div>
            </>
          )}
        </div>
      </TeacherCard>
    </div>
  );
}

function GrammarQuestionRow({
  category,
  item,
  range
}: {
  category: string;
  item: BasGrammarQuestionItem;
  range: StatisticsRange;
}) {
  return (
    <li>
      <Link
        aria-label={`查看${item.title}第 ${item.questionOrder} 题的单题详情`}
        className="grid gap-3 rounded-xl border border-student-border bg-white p-3.5 transition hover:border-student-primary-border hover:shadow-[0_5px_18px_rgba(60,47,119,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30 sm:grid-cols-[52px_minmax(0,1fr)_210px] sm:items-center"
        href={basQuestionStatisticsHref(item.itemId, item.questionIdentity, {
          context: "grammar",
          category,
          range
        })}
      >
        <div className="flex items-center justify-between gap-3 sm:block">
          <RankBadge rank={item.rank} />
          <span className="text-[11px] font-semibold text-student-muted sm:hidden">
            {formatCount(item.studentCount)} 名有效学生 · {formatCount(item.validAnswers)} 次作答
          </span>
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-bold text-student-text" title={item.title}>
              {item.title}
            </p>
            <span className="rounded-full border border-student-border bg-student-bg px-2 py-0.5 text-[11px] font-semibold text-student-muted">
              第 {item.questionOrder} 题
            </span>
          </div>
          <p className="mt-1 text-xs text-student-muted">
            编号 {item.displayNumber ?? "—"} · 有效学生 {formatCount(item.studentCount)} 人 · 有效作答 {formatCount(item.validAnswers)} 次
          </p>
          {item.prompt ? (
            <p className="mt-2 line-clamp-2 text-sm leading-6 text-student-muted">{item.prompt}</p>
          ) : null}
          <span className="mt-2 inline-flex text-xs font-semibold text-student-primary">
            查看单题详情
          </span>
        </div>
        <div>
          <AccuracyDisplay
            accuracy={item.accuracy}
            sampleLabel={`${formatCount(item.studentCount)} 名有效学生 · ${formatCount(item.validAnswers)} 次作答`}
            tone="compact"
          />
        </div>
      </Link>
    </li>
  );
}
