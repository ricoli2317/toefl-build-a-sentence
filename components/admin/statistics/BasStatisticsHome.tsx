"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Loader2,
  RotateCcw,
  Search,
  X
} from "lucide-react";
import {
  TeacherAccuracyBar,
  TeacherCard,
  TeacherSectionTitle
} from "@/components/teacher/TeacherUI";
import {
  fetchAdminStatistics,
  isAbortError,
  rangeDependencyKey,
  statisticsErrorText
} from "@/lib/adminStatistics/client.ts";
import { formatCount, formatIsoDate } from "@/lib/adminStatistics/format.ts";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range.ts";
import {
  BAS_STATISTICS_HOME_HREF,
  basSetStatisticsHref,
  basStatisticsHomeHref
} from "@/lib/adminStatistics/routes.ts";
import type {
  BasRankingItem,
  BasRankingResponse,
  StatisticsRange,
  StatisticsRangeKind
} from "@/lib/adminStatistics/types.ts";
import { BasGrammarPanel } from "./BasGrammarPanel";
import { BasStudentSearch } from "./BasStudentSearch";
import {
  AccuracyDisplay,
  EmptyPanel,
  PanelError,
  RankBadge,
  SampleStateBadge,
  StatisticsSkeletonRows
} from "./BasStatisticsUI";

const HOME_PAGE_SIZE = 10;

const ALL_TIME: StatisticsRange = {
  kind: "all",
  from: null,
  to: null,
  label: "全部时间"
};

const RANGE_OPTIONS: Array<{ value: StatisticsRangeKind; label: string }> = [
  { value: "all", label: "全部时间" },
  { value: "7d", label: "最近 7 天" },
  { value: "30d", label: "最近 30 天" },
  { value: "90d", label: "最近 90 天" },
  { value: "custom", label: "自定义范围" }
];

export function BasStatisticsHome({
  initial
}: {
  initial?: {
    rangeKind: StatisticsRangeKind;
    from: string;
    to: string;
    search: string;
    pages: number;
  };
}) {
  const [rangeKind, setRangeKind] = useState<StatisticsRangeKind>(
    initial?.rangeKind ?? "all"
  );
  const [customFrom, setCustomFrom] = useState(initial?.from ?? "");
  const [customTo, setCustomTo] = useState(initial?.to ?? "");
  const [searchInput, setSearchInput] = useState(initial?.search ?? "");
  const [search, setSearch] = useState(initial?.search ?? "");
  const [items, setItems] = useState<BasRankingItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [resolvedRange, setResolvedRange] = useState<StatisticsRange>(ALL_TIME);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [rankingReady, setRankingReady] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [error, setError] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");
  const requestId = useRef(0);
  const loadMoreController = useRef<AbortController | null>(null);
  const restorePages = useRef(
    Math.min(Math.max(Math.round(initial?.pages ?? 1), 1), 20)
  );

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const rangeResolution = useMemo(
    () => resolveStatisticsRange({ kind: rangeKind, from: customFrom, to: customTo }),
    [rangeKind, customFrom, customTo]
  );
  const requestedRange = rangeResolution.range;
  const activeRange = requestedRange ?? resolvedRange;
  const searchActive = search.length > 0;

  useEffect(() => {
    const id = ++requestId.current;
    loadMoreController.current?.abort();
    loadMoreController.current = null;
    if (!requestedRange || rangeResolution.error) {
      setLoading(false);
      setLoadingMore(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setLoadingMore(false);
    setError("");
    setLoadMoreError("");
    setPage(1);

    const params = new URLSearchParams();
    params.set("range", requestedRange.kind);
    if (requestedRange.kind === "custom") {
      params.set("from", requestedRange.from ?? "");
      params.set("to", requestedRange.to ?? "");
    }
    if (search) params.set("search", search);
    params.set("page", "1");
    const pagesToRestore = restorePages.current;
    if (pagesToRestore > 1) {
      params.set("pageSize", String(pagesToRestore * HOME_PAGE_SIZE));
    }

    fetchAdminStatistics<BasRankingResponse>(
      `/api/admin/statistics/bas/ranking?${params.toString()}`,
      controller.signal
    )
      .then((data) => {
        if (requestId.current !== id) return;
        setItems(data.items);
        setPage(pagesToRestore);
        restorePages.current = 1;
        setTotal(data.total);
        setHasMore(data.hasMore);
        setResolvedRange(data.range);
        setRankingReady(true);
      })
      .catch((loadError) => {
        if (requestId.current !== id || isAbortError(loadError)) return;
        setError(statisticsErrorText(loadError, "BAS 统计加载失败，请稍后重试。"));
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [requestedRange, rangeResolution.error, search, reloadToken]);

  async function loadMore() {
    if (loading || loadingMore || !hasMore) return;
    const id = ++requestId.current;
    loadMoreController.current?.abort();
    const controller = new AbortController();
    loadMoreController.current = controller;
    setLoadingMore(true);
    setLoadMoreError("");

    const params = new URLSearchParams();
    params.set("range", activeRange.kind);
    if (activeRange.kind === "custom") {
      params.set("from", activeRange.from ?? "");
      params.set("to", activeRange.to ?? "");
    }
    if (search) params.set("search", search);
    params.set("page", String(page + 1));

    try {
      const data = await fetchAdminStatistics<BasRankingResponse>(
        `/api/admin/statistics/bas/ranking?${params.toString()}`,
        controller.signal
      );
      if (requestId.current !== id) return;
      setItems((current) => {
        const seen = new Set(current.map((item) => item.itemId));
        return [...current, ...data.items.filter((item) => !seen.has(item.itemId))];
      });
      setPage(data.page);
      setTotal(data.total);
      setHasMore(data.hasMore);
      setResolvedRange(data.range);
    } catch (loadError) {
      if (requestId.current !== id || isAbortError(loadError)) return;
      setLoadMoreError(statisticsErrorText(loadError, "加载更多失败，请稍后重试。"));
    } finally {
      if (requestId.current === id) setLoadingMore(false);
    }
  }

  function clearSearch() {
    setSearchInput("");
    setSearch("");
  }

  function resetFilters() {
    setRangeKind("all");
    setCustomFrom("");
    setCustomTo("");
    clearSearch();
  }

  const filtersActive = rangeKind !== "all" || searchInput.trim().length > 0;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.pathname !== BAS_STATISTICS_HOME_HREF) return;
    if (!requestedRange) return;
    const href = basStatisticsHomeHref({
      range: requestedRange,
      search,
      pages: page
    });
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== href) window.history.replaceState(null, "", href);
  }, [requestedRange, search, page]);

  const detailNavigation = {
    range: activeRange,
    home: { search, pages: page }
  };

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-student-primary">BAS 统计</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-student-text">
            套题难度排行
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-student-muted">
            每名学生只取历史首次完整练习；正确率越低，难度排名越靠前。至少 5 名首次有效成绩学生才参与排名。
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-student-border bg-white px-3 py-1.5 text-xs font-semibold text-student-muted">
          <CalendarDays aria-hidden="true" size={15} />
          统计范围：{requestedRange?.label ?? resolvedRange.label}
        </div>
      </header>

      <TeacherCard className="p-4">
        <div className="grid gap-3">
          <div className="relative w-full max-w-4xl">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-student-muted"
              size={18}
            />
            <input
              aria-label="搜索套题名称、编号、题目内容或日期"
              className="teacher-input statistics-search-input w-full pl-10 pr-10"
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="搜索套题、编号、题目或日期"
              type="search"
              value={searchInput}
            />
            {searchInput ? (
              <button
                aria-label="清空搜索"
                className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-student-muted hover:bg-student-primary-soft hover:text-student-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
                onClick={clearSearch}
                type="button"
              >
                <X aria-hidden="true" size={16} />
              </button>
            ) : null}
            {searchInput.trim() !== search ? (
              <Loader2
                aria-hidden="true"
                className="absolute right-10 top-1/2 -translate-y-1/2 animate-spin text-student-primary"
                size={15}
              />
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              aria-label="选择统计时间范围"
              className="flex flex-wrap gap-1.5"
              role="group"
            >
              {RANGE_OPTIONS.map((option) => (
                <button
                  aria-pressed={rangeKind === option.value}
                  className={
                    rangeKind === option.value
                      ? "inline-flex min-h-10 items-center justify-center rounded-[10px] border border-student-primary bg-student-primary px-3 py-1.5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(107,92,246,0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
                      : "teacher-button-secondary min-h-10 px-3 py-1.5"
                  }
                  key={option.value}
                  onClick={() => setRangeKind(option.value)}
                  type="button"
                >
                  {option.label}
                </button>
              ))}
            </div>
            {rangeKind === "custom" ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  aria-label="开始日期"
                  className="teacher-input w-[145px]"
                  id="bas-date-from"
                  onChange={(event) => setCustomFrom(event.target.value)}
                  type="date"
                  value={customFrom}
                />
                <span className="text-xs font-semibold text-student-muted">至</span>
                <input
                  aria-label="结束日期"
                  className="teacher-input w-[145px]"
                  id="bas-date-to"
                  onChange={(event) => setCustomTo(event.target.value)}
                  type="date"
                  value={customTo}
                />
              </div>
            ) : null}
            {filtersActive ? (
              <button
                className="teacher-button-secondary ml-auto min-h-10 px-3 py-1.5"
                onClick={resetFilters}
                type="button"
              >
                <RotateCcw aria-hidden="true" size={15} />
                重置筛选
              </button>
            ) : null}
          </div>
        </div>
        {rangeKind === "custom" && (!customFrom || !customTo) ? (
          <p className="mt-3 text-sm font-medium text-student-muted">
            请选择开始和结束日期；两项都有效后才会刷新统计。
          </p>
        ) : rangeResolution.error ? (
          <p className="mt-3 text-sm font-semibold text-student-error" role="alert">
            {rangeResolution.error}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-student-muted">
          <span>
            首次正确率 = 每名学生历史首次完整练习的合并正确率；参与学生与练习次数为所选时间范围内的正式套题口径。
          </span>
          {searchActive ? (
            <span className="font-semibold text-student-primary">
              搜索结果保留全局排名
            </span>
          ) : null}
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-student-border px-4 py-4 sm:px-5">
          <div>
            <TeacherSectionTitle>
              {searchActive ? "搜索结果" : "难度排行"}
            </TeacherSectionTitle>
            <p className="mt-1 text-xs leading-5 text-student-muted">
              {loading && searchActive
                ? "正在搜索全部 BAS 套题；结果将保留全局排名。"
                : searchActive
                  ? `共 ${formatCount(total)} 套匹配；排名仍是全部 BAS 套题的当前全局排名。`
                  : "正确率由低到高排名；并列名次相同，加载更多按稳定顺序追加。"}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-semibold text-student-muted">
            {loading ? (
              <span className="inline-flex items-center gap-1.5 text-student-primary" role="status">
                <Loader2 aria-hidden="true" className="animate-spin" size={14} />
                加载中
              </span>
            ) : (
              <span className="tabular-nums">
                已显示 {formatCount(items.length)} / {formatCount(total)}
              </span>
            )}
          </div>
        </div>

        {error ? (
          <div className="p-4 sm:p-5">
            <PanelError text={error} onRetry={() => setReloadToken((value) => value + 1)} />
          </div>
        ) : null}

        {loading && items.length === 0 && !error ? (
          <div className="p-4 sm:p-5">
            <StatisticsSkeletonRows rows={6} />
          </div>
        ) : null}

        {!loading && !error && items.length === 0 ? (
          <div className="p-4 sm:p-5">
            {searchActive ? (
              <div className="grid gap-3">
                <EmptyPanel text="没有找到匹配的套题。可尝试套题名称、编号、题目内容或日期。" />
                <button className="teacher-button-secondary justify-self-center" onClick={clearSearch} type="button">
                  清空搜索，返回默认排行
                </button>
              </div>
            ) : (
              <EmptyPanel text="当前时间范围内没有达到排名门槛的套题。至少需要 5 名首次有效成绩学生。" />
            )}
          </div>
        ) : null}

        {items.length > 0 ? (
          <div className="p-3 sm:p-4">
            <div
              aria-hidden="true"
              className="hidden gap-3 px-3.5 pb-2 text-[11px] font-semibold text-student-muted xl:grid xl:grid-cols-[52px_minmax(0,1fr)_110px_110px_210px_84px]"
            >
              <span>排名</span>
              <span>套题</span>
              <span>参与学生</span>
              <span>练习次数</span>
              <span>首次正确率</span>
              <span className="text-right">详情</span>
            </div>
            <ol
              aria-busy={loading}
              className={`grid list-none gap-2.5 transition-opacity ${loading ? "opacity-60" : "opacity-100"}`}
            >
              {items.map((item) => (
                <RankingRow
                  item={item}
                  key={item.itemId}
                  navigation={detailNavigation}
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
                  ? `还有 ${formatCount(Math.max(0, total - items.length))} 套未加载`
                  : items.length > 0
                    ? "已显示全部套题"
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
                  {loadingMore ? "正在加载" : "加载更多（10 套）"}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </TeacherCard>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.75fr)]">
        <BasGrammarPanel enabled={rankingReady} range={activeRange} />
        <BasStudentSearch
          backHref={basStatisticsHomeHref({
            range: activeRange,
            search,
            pages: page
          })}
          range={activeRange}
          source="bas"
        />
      </div>
    </div>
  );
}

function RankingRow({
  item,
  navigation
}: {
  item: BasRankingItem;
  navigation: {
    range: StatisticsRange;
    home: { search: string; pages: number };
  };
}) {
  const detailHref = basSetStatisticsHref(item.itemId, navigation);
  return (
    <li>
      <article className="grid gap-2.5 rounded-xl border border-student-border bg-white p-3 transition hover:border-student-primary-border hover:shadow-[0_5px_18px_rgba(60,47,119,0.06)] xl:grid-cols-[52px_minmax(0,1fr)_110px_110px_210px_84px] xl:items-center xl:gap-3 xl:p-3.5">
        <div className="flex items-start justify-between gap-3 xl:hidden">
          <div className="flex min-w-0 items-start gap-2.5">
            <RankBadge rank={item.rank} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-student-text" title={item.title}>
                {item.title}
              </p>
              <p className="mt-0.5 text-[11px] text-student-muted">
                编号 {item.displayNumber ?? "—"} · 首次出现 {formatIsoDate(item.firstSeenDate)}
              </p>
              {item.sampleState !== "ranked" ? (
                <div className="mt-1.5">
                  <SampleStateBadge firstValidStudents={item.firstValidStudents} state={item.sampleState} />
                </div>
              ) : null}
            </div>
          </div>
          <Link
            aria-label={`查看${item.title}详情`}
            className="inline-flex min-h-8 shrink-0 items-center gap-0.5 text-xs font-semibold text-student-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
            href={detailHref}
          >
            详情
            <ArrowRight aria-hidden="true" size={13} />
          </Link>
        </div>

        <div className="hidden xl:block">
          <RankBadge rank={item.rank} />
        </div>

        <div className="hidden min-w-0 xl:block">
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 truncate text-sm font-bold text-student-text" title={item.title}>
              {item.title}
            </p>
            {item.sampleState !== "ranked" ? (
              <span className="inline-flex">
                <SampleStateBadge firstValidStudents={item.firstValidStudents} state={item.sampleState} />
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-student-muted">
            编号 {item.displayNumber ?? "—"} · 首次出现 {formatIsoDate(item.firstSeenDate)}
          </p>
        </div>

        <div className="hidden xl:block">
          <p className="text-sm font-semibold tabular-nums text-student-text">
            {formatCount(item.participantCount)}
          </p>
          <p className="mt-0.5 text-[11px] text-student-muted">完成正式练习</p>
        </div>
        <div className="hidden xl:block">
          <p className="text-sm font-semibold tabular-nums text-student-text">
            {formatCount(item.practiceCount)}
          </p>
          <p className="mt-0.5 text-[11px] text-student-muted">正式套题练习</p>
        </div>
        <div className="hidden xl:block">
          <AccuracyDisplay
            accuracy={item.firstAccuracy}
            sampleLabel={`${formatCount(item.firstValidStudents)} 人首次有效`}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 xl:hidden">
          <MobileMetric label="参与学生" value={formatCount(item.participantCount)} />
          <MobileMetric label="练习次数" value={formatCount(item.practiceCount)} />
          <MobileMetric label="首次样本" value={`${formatCount(item.firstValidStudents)} 人`} />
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
          className="hidden min-h-9 items-center justify-end gap-1 text-sm font-semibold text-student-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30 xl:inline-flex xl:justify-self-end"
          href={detailHref}
        >
          查看详情
          <ArrowRight aria-hidden="true" size={15} />
        </Link>
      </article>
    </li>
  );
}

function MobileMetric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-medium text-student-muted">{label}</p>
      <p className="mt-0.5 text-xs font-semibold tabular-nums text-student-text">{value}</p>
    </div>
  );
}
