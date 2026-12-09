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
  READING_TAB_META,
  clampReadingPages
} from "@/lib/adminStatistics/reading.ts";
import {
  READING_STATISTICS_HOME_HREF,
  clampPages,
  readingFullSetDetailHref,
  readingHomeHref,
  readingMaterialDetailHref,
  readingRankingApiPath
} from "@/lib/adminStatistics/readingRoutes.ts";
import type {
  ReadingFullSetRankingItem,
  ReadingRankingItem,
  ReadingRankingResponse,
  ReadingTab
} from "@/lib/adminStatistics/readingTypes.ts";
import type {
  StatisticsRange,
  StatisticsRangeKind
} from "@/lib/adminStatistics/types.ts";
import { StatisticsRangePicker } from "./StatisticsRangePicker";
import { StatisticsStudentSearch } from "./BasStudentSearch";
import {
  AccuracyDisplay,
  EmptyPanel,
  PanelError,
  RankBadge,
  StatisticsSkeletonRows
} from "./BasStatisticsUI";
import { ReadingAnalysisPanel } from "./ReadingAnalysisPanel";
import {
  ReadingCountMetric,
  ReadingSampleBadge,
  ReadingTabBar
} from "./ReadingStatisticsUI";

const HOME_PAGE_SIZE = 10;

const ALL_TIME: StatisticsRange = {
  kind: "all",
  from: null,
  to: null,
  label: "全部时间"
};

type TabSearchState = Record<ReadingTab, string>;
type TabPageState = Record<ReadingTab, number>;

export function ReadingStatisticsHome({
  initial
}: {
  initial?: {
    tab: ReadingTab;
    rangeKind: StatisticsRangeKind;
    from: string;
    to: string;
    search: string;
    pages: number;
  };
}) {
  const initialTab = initial?.tab ?? "ctw";
  const [tab, setTab] = useState<ReadingTab>(initialTab);
  const [rangeKind, setRangeKind] = useState<StatisticsRangeKind>(
    initial?.rangeKind ?? "all"
  );
  const [customFrom, setCustomFrom] = useState(initial?.from ?? "");
  const [customTo, setCustomTo] = useState(initial?.to ?? "");
  const [rapDimension, setRapDimension] = useState<"question_category" | "theme">(
    "question_category"
  );
  const [searchInputs, setSearchInputs] = useState<TabSearchState>({
    ctw: initialTab === "ctw" ? initial?.search ?? "" : "",
    rdl: initialTab === "rdl" ? initial?.search ?? "" : "",
    rap: initialTab === "rap" ? initial?.search ?? "" : "",
    "full-set": initialTab === "full-set" ? initial?.search ?? "" : ""
  });
  const [searches, setSearches] = useState<TabSearchState>({
    ctw: initialTab === "ctw" ? initial?.search ?? "" : "",
    rdl: initialTab === "rdl" ? initial?.search ?? "" : "",
    rap: initialTab === "rap" ? initial?.search ?? "" : "",
    "full-set": initialTab === "full-set" ? initial?.search ?? "" : ""
  });
  const [pagesByTab, setPagesByTab] = useState<TabPageState>({
    ctw: initialTab === "ctw" ? clampPages(initial?.pages ?? 1) : 1,
    rdl: initialTab === "rdl" ? clampPages(initial?.pages ?? 1) : 1,
    rap: initialTab === "rap" ? clampPages(initial?.pages ?? 1) : 1,
    "full-set": initialTab === "full-set" ? clampPages(initial?.pages ?? 1) : 1
  });
  const [ranking, setRanking] = useState<ReadingRankingResponse | null>(null);
  const [resolvedRange, setResolvedRange] = useState<StatisticsRange>(ALL_TIME);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const requestId = useRef(0);
  const loadMoreController = useRef<AbortController | null>(null);
  const pagesRef = useRef(pagesByTab);
  pagesRef.current = pagesByTab;

  const searchInput = searchInputs[tab];
  const search = searches[tab];
  const pages = pagesByTab[tab];

  const rangeResolution = useMemo(
    () => resolveStatisticsRange({ kind: rangeKind, from: customFrom, to: customTo }),
    [rangeKind, customFrom, customTo]
  );
  const requestedRange = rangeResolution.range;
  const activeRange = requestedRange ?? resolvedRange;
  const searchActive = search.length > 0;

  useEffect(() => {
    const normalized = searchInput.trim();
    if (searches[tab] === normalized) return;
    const timer = setTimeout(() => {
      setSearches((current) => ({ ...current, [tab]: normalized }));
      setPagesByTab((current) => ({ ...current, [tab]: 1 }));
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, searches, tab]);

  useEffect(() => {
    const id = ++requestId.current;
    loadMoreController.current?.abort();
    loadMoreController.current = null;
    setLoadingMore(false);
    setLoadMoreError("");

    if (!requestedRange || rangeResolution.error) {
      setLoading(false);
      setRanking(null);
      return;
    }

    const controller = new AbortController();
    const restorePages = clampReadingPages(pagesRef.current[tab]);
    setLoading(true);
    setError("");
    setRanking(null);

    fetchAdminStatistics<ReadingRankingResponse>(
      readingRankingApiPath({
        tab,
        range: requestedRange,
        search,
        page: 1,
        pageSize: restorePages * HOME_PAGE_SIZE
      }),
      controller.signal
    )
      .then((data) => {
        if (requestId.current !== id) return;
        setRanking(data);
        setResolvedRange(data.range);
        setPagesByTab((current) => ({ ...current, [tab]: restorePages }));
      })
      .catch((loadError) => {
        if (requestId.current !== id || isAbortError(loadError)) return;
        setError(statisticsErrorText(loadError, "阅读统计加载失败，请稍后重试。"));
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [tab, requestedRange, rangeResolution.error, search, reloadToken]);

  async function loadMore() {
    if (loading || loadingMore || !ranking?.hasMore) return;
    const id = ++requestId.current;
    loadMoreController.current?.abort();
    const controller = new AbortController();
    loadMoreController.current = controller;
    setLoadingMore(true);
    setLoadMoreError("");

    try {
      const data = await fetchAdminStatistics<ReadingRankingResponse>(
        readingRankingApiPath({
          tab,
          range: activeRange,
          search,
          page: pages + 1,
          pageSize: HOME_PAGE_SIZE
        }),
        controller.signal
      );
      if (requestId.current !== id) return;
      setRanking((current) => {
        if (!current || current.kind !== data.kind) return data;
        if (current.kind === "material" && data.kind === "material") {
          const seen = new Set(current.items.map((item) => item.itemId));
          return {
            ...data,
            items: [
              ...current.items,
              ...data.items.filter((item) => !seen.has(item.itemId))
            ]
          };
        }
        if (current.kind === "full-set" && data.kind === "full-set") {
          const seen = new Set(current.items.map((item) => item.fullSetId));
          return {
            ...data,
            items: [
              ...current.items,
              ...data.items.filter((item) => !seen.has(item.fullSetId))
            ]
          };
        }
        return data;
      });
      setResolvedRange(data.range);
      setPagesByTab((current) => ({ ...current, [tab]: Math.max(1, data.page) }));
    } catch (loadError) {
      if (requestId.current !== id || isAbortError(loadError)) return;
      setLoadMoreError(statisticsErrorText(loadError, "加载更多失败，请稍后重试。"));
    } finally {
      if (requestId.current === id) setLoadingMore(false);
    }
  }

  function selectTab(nextTab: ReadingTab) {
    if (nextTab === tab) return;
    loadMoreController.current?.abort();
    setTab(nextTab);
  }

  function changeRangeKind(nextKind: StatisticsRangeKind) {
    setRangeKind(nextKind);
    setPagesByTab({ ctw: 1, rdl: 1, rap: 1, "full-set": 1 });
  }

  function changeCustomFrom(value: string) {
    setCustomFrom(value);
    setPagesByTab({ ctw: 1, rdl: 1, rap: 1, "full-set": 1 });
  }

  function changeCustomTo(value: string) {
    setCustomTo(value);
    setPagesByTab({ ctw: 1, rdl: 1, rap: 1, "full-set": 1 });
  }

  function setSearchInput(value: string) {
    setSearchInputs((current) => ({ ...current, [tab]: value }));
  }

  function clearSearch() {
    setSearchInputs((current) => ({ ...current, [tab]: "" }));
    setSearches((current) => ({ ...current, [tab]: "" }));
    setPagesByTab((current) => ({ ...current, [tab]: 1 }));
  }

  function resetFilters() {
    setRangeKind("all");
    setCustomFrom("");
    setCustomTo("");
    setSearchInputs({ ctw: "", rdl: "", rap: "", "full-set": "" });
    setSearches({ ctw: "", rdl: "", rap: "", "full-set": "" });
    setPagesByTab({ ctw: 1, rdl: 1, rap: 1, "full-set": 1 });
  }

  const filtersActive =
    rangeKind !== "all" || searchInputs.ctw.trim() !== "" ||
    searchInputs.rdl.trim() !== "" || searchInputs.rap.trim() !== "" ||
    searchInputs["full-set"].trim() !== "";

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.pathname !== READING_STATISTICS_HOME_HREF) return;
    if (!requestedRange) return;
    if (rangeDependencyKey(requestedRange) !== rangeDependencyKey(activeRange)) return;
    const href = readingHomeHref({
      tab,
      range: requestedRange,
      search,
      pages
    });
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== href) window.history.replaceState(null, "", href);
  }, [tab, requestedRange, activeRange, search, pages]);

  const homeContext = { search, pages };
  const meta = READING_TAB_META[tab];

  return (
    <div className="reading-theme grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-student-primary">阅读统计</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-student-text">
            阅读难度与专项教学分析
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-student-muted">
            每名学生只取历史首次完整练习；正确率越低，难度排名越靠前。至少 5 名首次有效成绩学生才参与排名。
            Full Set 使用独立的整套首次完成口径。
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-student-border bg-white px-3 py-1.5 text-xs font-semibold text-student-muted">
          <CalendarDays aria-hidden="true" size={15} />
          统计范围：{requestedRange?.label ?? resolvedRange.label}
        </div>
      </header>

      <TeacherCard className="p-4">
        <div className="grid gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold text-student-muted">题型</p>
            <ReadingTabBar activeTab={tab} onChange={selectTab} />
          </div>

          <div className="grid gap-3">
            <div className="relative w-full max-w-4xl">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-student-muted"
                size={18}
              />
              <input
                aria-label={tab === "full-set"
                  ? "搜索 Full Set 名称、编号或日期"
                  : `搜索 ${meta.label} 题目名称、编号、材料内容或日期`}
                className="teacher-input statistics-search-input w-full pl-10 pr-10"
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder={tab === "full-set"
                  ? "搜索全套题名称、编号或日期"
                  : `搜索 ${meta.label} 题目、编号、材料内容或日期`}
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

            <StatisticsRangePicker
              customFrom={customFrom}
              customTo={customTo}
              error={rangeResolution.error ?? undefined}
              onCustomFromChange={changeCustomFrom}
              onCustomToChange={changeCustomTo}
              onRangeKindChange={changeRangeKind}
              rangeKind={rangeKind}
              resetLabel="重置筛选"
              showReset={filtersActive}
              onReset={resetFilters}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-student-muted">
              <span>
                {tab === "full-set"
                  ? "Full Set 排名先确定每名学生历史首次完整套题，再应用时间范围；子题组成绩不替代整套成绩。"
                  : "首次正确率 = 每名学生历史首次完整材料的合并正确率；Full Set 内对应子题组也纳入逻辑材料首次身份。"}
              </span>
              {searchActive ? (
                <span className="font-semibold text-student-primary">
                  搜索结果保留完整题型范围内的真实排名
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-student-border px-4 py-4 sm:px-5">
          <div>
            <TeacherSectionTitle>
              {searchActive
                ? "搜索结果"
                : tab === "full-set"
                  ? "Full Set 难度排行"
                  : "难度排行"}
            </TeacherSectionTitle>
            <p className="mt-1 text-xs leading-5 text-student-muted">
              {loading && searchActive
                ? `正在搜索全部 ${meta.label} 题库；结果将保留完整题型范围内的全局排名。`
                : searchActive
                  ? `共 ${formatCount(ranking?.total ?? 0)} 条匹配；排名仍是全部 ${meta.label} 题目的当前全局排名。`
                  : tab === "full-set"
                    ? "正确率由低到高排名；并列名次相同，加载更多按稳定顺序追加。"
                    : "正确率由低到高排名；并列名次相同，加载更多按稳定顺序追加。"}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-semibold text-student-muted">
            {loading ? (
              <span className="inline-flex items-center gap-1.5 text-student-primary" role="status">
                <Loader2 aria-hidden="true" className="animate-spin" size={14} />
                加载中
              </span>
            ) : ranking ? (
              <span className="tabular-nums">
                已显示 {formatCount(ranking.items.length)} / {formatCount(ranking.total)}
              </span>
            ) : null}
          </div>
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

        {!loading && !error && ranking && ranking.items.length === 0 ? (
          <div className="p-4 sm:p-5">
            {searchActive ? (
              <div className="grid gap-3">
                <EmptyPanel
                  text={tab === "full-set"
                    ? "没有找到匹配的 Full Set。可尝试套题编号或日期。"
                    : "没有找到匹配的阅读题目。可尝试题目名称、编号、材料内容、日期或套题标识。"}
                />
                <button
                  className="teacher-button-secondary justify-self-center"
                  onClick={clearSearch}
                  type="button"
                >
                  清空搜索，返回默认排行
                </button>
              </div>
            ) : (
              <EmptyPanel
                text={tab === "full-set"
                  ? "当前时间范围内没有达到排名门槛的 Full Set。至少需要 5 名首次有效成绩学生。"
                  : "当前时间范围内没有达到排名门槛的题目。至少需要 5 名首次有效成绩学生。"}
              />
            )}
          </div>
        ) : null}

        {!loading && !error && ranking && ranking.items.length > 0 ? (
          <div className="p-3 sm:p-4">
            <div
              aria-hidden="true"
              className="hidden gap-3 px-3.5 pb-2 text-[11px] font-semibold text-student-muted xl:grid xl:grid-cols-[52px_minmax(0,1fr)_130px_210px_84px]"
            >
              <span>排名</span>
              <span>题目</span>
              <span>日期 / 套题</span>
              <span>首次正确率</span>
              <span className="text-right">详情</span>
            </div>
            <ol className="grid list-none gap-2.5">
              {ranking.kind === "material"
                ? ranking.items.map((item) => (
                    <MaterialRankingRow
                      home={homeContext}
                      item={item}
                      key={item.itemId}
                      range={activeRange}
                    />
                  ))
                : ranking.items.map((item) => (
                    <FullSetRankingRow
                      home={homeContext}
                      item={item}
                      key={item.fullSetId}
                      range={activeRange}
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
                {ranking.hasMore
                  ? `还有 ${formatCount(Math.max(0, ranking.total - ranking.items.length))} 条未加载`
                  : ranking.items.length > 0
                    ? "已显示全部匹配题目"
                    : ""}
              </p>
              {ranking.hasMore ? (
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

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.75fr)]">
        <ReadingAnalysisPanel
          enabled={Boolean(requestedRange) && !rangeResolution.error}
          homePages={pages}
          homeSearch={search}
          onRapDimensionChange={(dimension) =>
            setRapDimension(dimension === "theme" ? "theme" : "question_category")
          }
          range={activeRange}
          rapDimension={rapDimension}
          tab={tab}
        />
        <StatisticsStudentSearch
          backHref={readingHomeHref({
            tab,
            range: activeRange,
            search: searches[tab],
            pages: pagesByTab[tab]
          })}
          range={activeRange}
          source="reading"
        />
      </div>
    </div>
  );
}

function MaterialRankingRow({
  home,
  item,
  range
}: {
  home: { search: string; pages: number };
  item: ReadingRankingItem;
  range: StatisticsRange;
}) {
  const detailHref = readingMaterialDetailHref(item.itemId, {
    tab: item.tab,
    range,
    source: "ranking",
    home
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
                编号 {item.displayNumber}
                {item.category ? ` · ${item.category}` : ""}
              </p>
              {item.sampleState !== "ranked" ? (
                <div className="mt-1.5">
                  <ReadingSampleBadge
                    firstValidStudents={item.firstValidStudents}
                    state={item.sampleState}
                  />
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
              <ReadingSampleBadge
                firstValidStudents={item.firstValidStudents}
                state={item.sampleState}
              />
            ) : null}
          </div>
          <p className="mt-1 text-xs text-student-muted">
            编号 {item.displayNumber}
            {item.category ? ` · ${item.category}` : ""}
          </p>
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

        <div className="grid grid-cols-2 gap-2 xl:hidden">
          <ReadingCountMetric label="首次样本" value={`${formatCount(item.firstValidStudents)} 人`} />
          <ReadingCountMetric label="首次出现" value={formatIsoDate(item.firstSeenDate)} />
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

function FullSetRankingRow({
  home,
  item,
  range
}: {
  home: { search: string; pages: number };
  item: ReadingFullSetRankingItem;
  range: StatisticsRange;
}) {
  const detailHref = readingFullSetDetailHref(item.fullSetId, {
    range,
    home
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
                完整套题{item.sourceLabel ? ` · 来源 ${item.sourceLabel}` : ""}
              </p>
              {item.sampleState !== "ranked" ? (
                <div className="mt-1.5">
                  <ReadingSampleBadge
                    firstValidStudents={item.firstValidStudents}
                    state={item.sampleState}
                  />
                </div>
              ) : null}
            </div>
          </div>
          <Link
            aria-label={`查看${item.fullSetId}详情`}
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
              <ReadingSampleBadge
                firstValidStudents={item.firstValidStudents}
                state={item.sampleState}
              />
            ) : null}
          </div>
          <p className="mt-1 text-xs text-student-muted">
            完整套题
            {item.sourceLabel ? ` · 来源 ${item.sourceLabel}` : ""}
          </p>
        </div>

        <div className="hidden xl:block">
          <p className="text-sm font-semibold tabular-nums text-student-text">
            {formatIsoDate(item.occurrenceDate)}
          </p>
          <p className="mt-0.5 text-[11px] text-student-muted">套题日期</p>
        </div>

        <div className="hidden xl:block">
          <AccuracyDisplay
            accuracy={item.firstAccuracy}
            sampleLabel={`${formatCount(item.firstValidStudents)} 人首次有效`}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 xl:hidden">
          <ReadingCountMetric label="首次样本" value={`${formatCount(item.firstValidStudents)} 人`} />
          <ReadingCountMetric label="套题日期" value={formatIsoDate(item.occurrenceDate)} />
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
          aria-label={`查看${item.fullSetId}详情`}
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
