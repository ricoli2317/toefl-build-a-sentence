"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Loader2
} from "lucide-react";
import {
  TeacherAccuracyBar,
  TeacherCard,
  TeacherSectionTitle,
  TeacherSkeleton
} from "@/components/teacher/TeacherUI";
import {
  fetchAdminStatistics,
  isAbortError,
  rangeDependencyKey,
  rangeQueryString,
  statisticsErrorText
} from "@/lib/adminStatistics/client.ts";
import {
  formatCount,
  formatDurationSeconds,
  formatPercent
} from "@/lib/adminStatistics/format.ts";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range.ts";
import {
  readingCategoryHref,
  readingFullSetDetailHref,
  readingMaterialDetailHref,
  readingQuestionDetailHref
} from "@/lib/adminStatistics/readingRoutes.ts";
import type { ReadingMaterialTab } from "@/lib/adminStatistics/readingTypes.ts";
import {
  basGrammarCategoryHref,
  basQuestionStatisticsHref,
  basSetStatisticsHref,
  studentStatisticsApiPath,
  unifiedStudentStatisticsHref
} from "@/lib/adminStatistics/routes.ts";
import type {
  StudentStatisticsSource,
  UnifiedStudentStatisticsNavigation
} from "@/lib/adminStatistics/routes.ts";
import {
  STUDENT_ABILITY_TYPES,
  STUDENT_HISTORY_FILTER_LABELS,
  STUDENT_HISTORY_FILTERS,
  STUDENT_WEAK_FILTER_LABELS,
  STUDENT_WEAK_FILTERS,
  studentAbilityModeLabel,
  type StudentAbilityItem,
  type StudentAbilityMode,
  type StudentAbilityResponse,
  type StudentAbilityType,
  type StudentCategoryAbilityItem,
  type StudentFixedCategoriesResponse,
  type StudentModeCategoriesResponse,
  type StudentFullSetAbility,
  type StudentFullSetTypeItem,
  type StudentHistoryFilter,
  type StudentHistoryItem,
  type StudentHistoryResponse,
  type StudentPracticeBucket,
  type StudentPracticeSummary,
  type StudentPracticeSummaryResponse,
  type StudentSingleQuestionCategoryItem,
  type StudentWeakFilter,
  type StudentWeakItem,
  type StudentWeakItemsResponse
} from "@/lib/adminStatistics/studentStatistics.ts";
import type {
  StatisticsRange,
  StatisticsRangeKind
} from "@/lib/adminStatistics/types.ts";
import { StatisticsRangePicker } from "./StatisticsRangePicker";
import {
  EmptyPanel,
  PanelError
} from "./BasStatisticsUI";
import {
  StudentAccuracy,
  StudentElapsedText,
  StudentMetricCard,
  StudentModeSwitch,
  StudentPagination,
  StudentPracticeTypeBadge,
  StudentSampleBadge,
  formatStudentDateTime,
  historyRecordKindLabel,
  studentPracticeTypeLabel
} from "./StudentStatisticsUI";

const ALL_TIME: StatisticsRange = {
  kind: "all",
  from: null,
  to: null,
  label: "全部时间"
};

const BUCKET_LABELS: Record<string, string> = {
  bas: "BAS 正式练习",
  ctw: "CTW 独立材料",
  rdl: "RDL 独立材料",
  rap: "RAP 独立材料",
  full_set: "Full Set 整套",
  full_set_internal: "Full Set 内部题组",
  bas_grammar: "BAS 语法专项",
  rap_category: "RAP 题型专项"
};

export function StudentStatisticsView({
  initial
}: {
  initial: {
    studentId: string;
    rangeKind: StatisticsRangeKind;
    from: string;
    to: string;
    mode: StudentAbilityMode;
    source: StudentStatisticsSource | null;
    backHref: string;
    backLabel: string;
  };
}) {
  const [rangeKind, setRangeKind] = useState<StatisticsRangeKind>(initial.rangeKind);
  const [customFrom, setCustomFrom] = useState(initial.from);
  const [customTo, setCustomTo] = useState(initial.to);
  const [mode, setMode] = useState<StudentAbilityMode>(initial.mode);
  const [weakFilter, setWeakFilter] = useState<StudentWeakFilter>("all");
  const [weakPage, setWeakPage] = useState(1);
  const [historyFilter, setHistoryFilter] = useState<StudentHistoryFilter>("all");
  const [historyPage, setHistoryPage] = useState(1);

  const rangeResolution = useMemo(
    () => resolveStatisticsRange({ kind: rangeKind, from: customFrom, to: customTo }),
    [customFrom, customTo, rangeKind]
  );
  const requestedRange = rangeResolution.range;
  const rangeKey = requestedRange ? rangeDependencyKey(requestedRange) : "invalid";

  useEffect(() => {
    setWeakPage(1);
    setHistoryPage(1);
  }, [rangeKey]);

  useEffect(() => {
    if (!requestedRange) return;
    const query: UnifiedStudentStatisticsNavigation = {
      range: requestedRange,
      mode,
      source: initial.source ?? undefined,
      back: initial.backHref
    };
    const href = unifiedStudentStatisticsHref(initial.studentId, query);
    window.history.replaceState(null, "", href);
  }, [
    initial.backHref,
    initial.source,
    initial.studentId,
    mode,
    requestedRange
  ]);

  const query = requestedRange ? rangeQueryString(requestedRange) : "";
  const base = studentStatisticsApiPath(initial.studentId, "summary");
  const summaryPath = requestedRange ? `${base}?${query}` : null;
  const abilityPath = requestedRange
    ? `${studentStatisticsApiPath(initial.studentId, "ability")}?${query}&mode=${mode}`
    : null;
  const categoriesPath = requestedRange
    ? `${studentStatisticsApiPath(initial.studentId, "categories")}?${query}&mode=${mode}`
    : null;
  const fixedCategoriesPath = requestedRange
    ? `${studentStatisticsApiPath(initial.studentId, "categories-fixed")}?${query}`
    : null;
  const weakPath = requestedRange
    ? `${studentStatisticsApiPath(initial.studentId, "weak")}?${query}&filter=${weakFilter}&page=${weakPage}`
    : null;
  const historyPath = requestedRange
    ? `${studentStatisticsApiPath(initial.studentId, "history")}?${query}&filter=${historyFilter}&page=${historyPage}`
    : null;

  const summary = useStudentStatisticsResource<StudentPracticeSummaryResponse>(summaryPath);
  const ability = useStudentStatisticsResource<StudentAbilityResponse>(abilityPath);
  const categories = useStudentStatisticsResource<StudentModeCategoriesResponse>(categoriesPath);
  const fixedCategories =
    useStudentStatisticsResource<StudentFixedCategoriesResponse>(fixedCategoriesPath);
  const weak = useStudentStatisticsResource<StudentWeakItemsResponse>(weakPath);
  const history = useStudentStatisticsResource<StudentHistoryResponse>(historyPath);

  const identity = summary.data?.student ?? null;
  const practiceSummary = summary.data?.summary ?? null;
  const activeRange = requestedRange ?? ALL_TIME;
  const studentCardError = summary.error && !summary.data ? summary.error : "";

  return (
    <div className="grid gap-6">
      <TeacherCard className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <Link
            className="teacher-button-secondary min-h-9 px-3 py-1.5"
            href={initial.backHref}
          >
            <ArrowLeft aria-hidden="true" size={15} />
            {initial.backLabel}
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-student-primary-border bg-student-primary-soft px-2.5 py-1 text-[11px] font-semibold text-student-primary">
              Admin 统计
            </span>
            <span className="inline-flex items-center rounded-full border border-student-border bg-student-bg px-2.5 py-1 text-[11px] font-semibold text-student-muted">
              仅该学生个人数据
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span
            aria-hidden="true"
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-student-primary-soft text-lg font-bold text-student-primary"
          >
            {(identity?.displayName ?? "学").slice(0, 1)}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold text-student-text">
              {identity?.displayName ??
                (summary.error ? "未找到有效学生" : "正在加载学生信息")}
            </h2>
            <p className="mt-0.5 truncate text-xs text-student-muted">
              {identity?.account ?? initial.studentId}
              {identity?.createdAt
                ? ` · 账号创建于 ${formatStudentDateTime(identity.createdAt)}`
                : ""}
            </p>
          </div>
        </div>

        {studentCardError ? (
          <div className="mt-4">
            <PanelError text={studentCardError} onRetry={summary.reload} />
          </div>
        ) : null}

        <p className="mt-4 rounded-xl border border-student-border bg-student-bg px-3.5 py-3 text-xs leading-5 text-student-muted">
          该页面是 BAS 与阅读统计共用的学生分析页，只统计统计范围内的有效学生。
          累计练习量使用全部已完成练习，不受能力模式切换影响；未知耗时不会被当作 0 秒。
        </p>
      </TeacherCard>

      <TeacherCard className="p-4 sm:p-5">
        <TeacherSectionTitle>时间范围与能力模式</TeacherSectionTitle>
        <div className="mt-3">
          <StatisticsRangePicker
            customFrom={customFrom}
            customTo={customTo}
            error={rangeResolution.error ?? undefined}
            onCustomFromChange={setCustomFrom}
            onCustomToChange={setCustomTo}
            onRangeKindChange={(value) => setRangeKind(value)}
            onReset={() => {
              setRangeKind("all");
              setCustomFrom("");
              setCustomTo("");
            }}
            rangeKind={rangeKind}
            resetLabel="重置为全部时间"
            showReset
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <StudentModeSwitch mode={mode} onChange={setMode} />
          {ability.loading || categories.loading || fixedCategories.loading ? (
            <span
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-student-primary"
              role="status"
            >
              <Loader2 aria-hidden="true" className="animate-spin" size={14} />
              正在更新能力统计
            </span>
          ) : null}
        </div>
        <p className="mt-3 text-[11px] leading-5 text-student-muted">
          切换能力模式只影响 BAS / CTW / RDL / RAP 能力、Full Set 整套能力和材料分类分析；
          累计练习量、练习历史、个人薄弱题与专项单题分类不会改变。
        </p>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="border-b border-student-border px-4 py-4 sm:px-5">
          <TeacherSectionTitle>累计练习概览</TeacherSectionTitle>
          <p className="mt-1 text-xs leading-5 text-student-muted">
            所选日期范围内全部已完成练习。BAS / CTW / RDL / RAP 分项练习量只统计独立练习；
            Full Set 整套完成单独统计，内部题组在整套记录中展示且不重复计入练习题数；
            语法与 RAP 题型专项独立统计。
          </p>
        </div>
        <div className="p-4 sm:p-5">
          {summary.error && !summary.data ? (
            <PanelError text={summary.error} onRetry={summary.reload} />
          ) : !practiceSummary ? (
            <SummarySkeleton />
          ) : (
            <>
              <div
                aria-busy={summary.loading}
                className={`grid gap-3 transition-opacity sm:grid-cols-2 xl:grid-cols-4 ${
                  summary.loading ? "opacity-60" : "opacity-100"
                }`}
              >
                <StudentMetricCard
                  hint={summaryCountHint(practiceSummary)}
                  label="累计练习次数"
                  value={formatCount(practiceSummary.total.practiceCount)}
                />
                <StudentMetricCard
                  hint="独立题组与 Full Set 内部题组按逻辑题组去重"
                  label="已完成不同逻辑题组"
                  value={formatCount(practiceSummary.total.distinctGroupCount)}
                />
                <StudentMetricCard
                  hint={elapsedHint(practiceSummary.total)}
                  label="累计有效练习时长"
                  value={
                    practiceSummary.total.timedPracticeCount > 0
                      ? formatDurationSeconds(practiceSummary.total.elapsedSeconds)
                      : "—"
                  }
                />
                <StudentMetricCard
                  hint="范围内最近一次已完成练习"
                  label="最近一次练习时间"
                  value={formatStudentDateTime(practiceSummary.total.lastPracticedAt)}
                />
              </div>

              <div className="mt-4 grid gap-2">
                {practiceSummary.buckets
                  .filter((bucket) => bucket.practiceCount > 0)
                  .map((bucket) => (
                    <BucketRow bucket={bucket} key={bucket.bucket} />
                  ))}
                {practiceSummary.total.practiceCount === 0 ? (
                  <EmptyPanel text="所选范围内暂无已完成练习记录。" />
                ) : null}
              </div>
            </>
          )}
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-student-border px-4 py-4 sm:px-5">
          <div>
            <TeacherSectionTitle>学生能力分析</TeacherSectionTitle>
            <p className="mt-1 text-xs leading-5 text-student-muted">
              当前模式：{studentAbilityModeLabel(mode)}。首次与最近一次身份先在全部历史中确定，再应用日期范围；
              首次或最近一次缺少有效成绩时不会再回退到其他练习。
              主能力按逻辑题组口径，可能包含未完成整套中的已完成子题组；累计概览和历史只计入完整 Full Set 父级，
              两者统计范围不同。
            </p>
          </div>
          {ability.loading ? (
            <span className="text-xs font-semibold text-student-primary" role="status">
              正在加载
            </span>
          ) : null}
        </div>
        <div className="p-4 sm:p-5">
          {ability.error && !ability.data ? (
            <PanelError text={ability.error} onRetry={ability.reload} />
          ) : !ability.data ? (
            <AbilitySkeleton />
          ) : (
            <>
              <div
                aria-busy={ability.loading}
                className={`grid gap-3 sm:grid-cols-2 xl:grid-cols-4 ${
                  ability.loading ? "opacity-60" : "opacity-100"
                }`}
              >
                {ability.data.abilities.map((item) => (
                  <AbilityCard item={item} key={item.practiceType} />
                ))}
              </div>
              <FullSetAbilityBlock fullSet={ability.data.fullSet} />
              <p className="mt-3 text-[11px] leading-5 text-student-muted">
                “有效样本”指所选模式下具有有效成绩的完成练习；“完成练习”包含缺少有效成绩或可靠耗时的完成记录。
                正确率按有效成绩的正确分与总分聚合，不使用各材料正确率的算术平均。
              </p>
            </>
          )}
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="border-b border-student-border px-4 py-4 sm:px-5">
          <TeacherSectionTitle>专项能力分析</TeacherSectionTitle>
          <p className="mt-1 text-xs leading-5 text-student-muted">
            不受全局 5 名学生排名门槛限制。材料分类与当前能力模式一致；BAS 语法点和 RAP 题型单题使用既有全部有效作答口径。
            Full Set 子题型使用每套首次完成的内部作答。同一道多标签题可进入多个语法分类，
            分类作答数不能相加作为学生实际总作答量。
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <div
            aria-busy={categories.loading || fixedCategories.loading}
            className={`grid gap-5 transition-opacity ${
              categories.loading || fixedCategories.loading ? "opacity-60" : "opacity-100"
            }`}
          >
            {categories.error && !categories.data ? (
              <PanelError text={categories.error} onRetry={categories.reload} />
            ) : null}
            {fixedCategories.error && !fixedCategories.data ? (
              <PanelError
                text={fixedCategories.error}
                onRetry={fixedCategories.reload}
              />
            ) : null}

            {!fixedCategories.data && !fixedCategories.error ? (
              <CategoriesSkeleton />
            ) : fixedCategories.data ? (
              <section>
                <CategorySectionTitle
                  note="单题统计单位；全部有效作答，不随首次/全部/最近一次切换"
                  title="BAS 语法点"
                />
                <SingleQuestionCategoryTable
                  emptyText="暂无有效作答，无法形成语法点分类。"
                  items={fixedCategories.data.grammar}
                  unitLabel="有效作答"
                />
              </section>
            ) : null}

            {!categories.data && !categories.error ? (
              <CategoriesSkeleton />
            ) : categories.data ? (
              <section className="grid gap-4 xl:grid-cols-3">
                <div>
                  <CategorySectionTitle
                    note={`逻辑材料统计单位；与当前模式（${studentAbilityModeLabel(mode)}）一致`}
                    title="CTW 材料主题"
                  />
                  <CategoryAbilityTable
                    emptyText="暂无有效 CTW 材料练习。"
                    items={categories.data.ctwTheme}
                  />
                </div>
                <div>
                  <CategorySectionTitle
                    note={`逻辑材料统计单位；与当前模式（${studentAbilityModeLabel(mode)}）一致`}
                    title="RDL 材料类型"
                  />
                  <CategoryAbilityTable
                    emptyText="暂无有效 RDL 材料练习。"
                    items={categories.data.rdlMaterialType}
                  />
                </div>
                <div>
                  <CategorySectionTitle
                    note={`逻辑材料统计单位；与当前模式（${studentAbilityModeLabel(mode)}）一致`}
                    title="RAP 材料主题"
                  />
                  <CategoryAbilityTable
                    emptyText="暂无有效 RAP 材料练习。"
                    items={categories.data.rapTheme}
                  />
                </div>
              </section>
            ) : null}

            {fixedCategories.data ? (
              <section>
                <CategorySectionTitle
                  note="单题统计单位；全部有效作答，不随首次/全部/最近一次切换"
                  title="RAP 题型分类"
                />
                <SingleQuestionCategoryTable
                  emptyText="暂无有效作答，无法形成 RAP 题型分类。"
                  items={fixedCategories.data.rapQuestion}
                  unitLabel="有效作答"
                />
              </section>
            ) : null}

            {fixedCategories.data ? (
              <section>
                <CategorySectionTitle
                  note="每套 Full Set 首次完成；使用该套内部子题组作答"
                  title="Full Set 子题型表现"
                />
                <FullSetTypeTable items={fixedCategories.data.fullSetTypes} />
              </section>
            ) : null}
          </div>
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="border-b border-student-border px-4 py-4 sm:px-5">
          <TeacherSectionTitle>个人薄弱题</TeacherSectionTitle>
          <p className="mt-1 text-xs leading-5 text-student-muted">
            仅统计该学生自己的有效作答，按正确率从低到高展示，并始终显示样本量。
            薄弱题使用全部有效练习，不随能力模式切换。点击进入的是全局题目统计，不是该学生个人数据。
          </p>
        </div>
        <div className="border-b border-student-border px-4 py-3 sm:px-5">
          <FilterChips
            ariaLabel="个人薄弱题筛选"
            labels={STUDENT_WEAK_FILTER_LABELS}
            onChange={(value) => {
              setWeakFilter(value);
              setWeakPage(1);
            }}
            options={STUDENT_WEAK_FILTERS}
            value={weakFilter}
          />
        </div>
        <div className="p-4 sm:p-5">
          {weak.error && !weak.data ? (
            <PanelError text={weak.error} onRetry={weak.reload} />
          ) : !weak.data ? (
            <WeakSkeleton />
          ) : weak.data.items.length === 0 ? (
            <EmptyPanel text="当前筛选与日期范围内暂无个人薄弱题有效样本。" />
          ) : (
            <div aria-busy={weak.loading} className={weak.loading ? "opacity-60" : "opacity-100"}>
              <ol className="grid list-none gap-2">
                {weak.data.items.map((item) => (
                  <WeakItemRow item={item} key={weakItemKey(item)} range={activeRange} />
                ))}
              </ol>
              <div className="mt-4">
                <StudentPagination
                  hasMore={weak.data.hasMore}
                  loading={weak.loading}
                  onNext={() => setWeakPage((value) => value + 1)}
                  onPrevious={() => setWeakPage((value) => Math.max(1, value - 1))}
                  page={weak.data.page}
                  pageSize={weak.data.pageSize}
                  total={weak.data.total}
                />
              </div>
            </div>
          )}
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="border-b border-student-border px-4 py-4 sm:px-5">
          <TeacherSectionTitle>个人练习历史</TeacherSectionTitle>
          <p className="mt-1 text-xs leading-5 text-student-muted">
            保留全部重复练习，按完成时间倒序，不受能力模式切换影响。Full Set 子题组已合并到整套记录中，
            不会重复展示成多条独立练习。
          </p>
        </div>
        <div className="border-b border-student-border px-4 py-3 sm:px-5">
          <FilterChips
            ariaLabel="个人练习历史筛选"
            labels={STUDENT_HISTORY_FILTER_LABELS}
            onChange={(value) => {
              setHistoryFilter(value);
              setHistoryPage(1);
            }}
            options={STUDENT_HISTORY_FILTERS}
            value={historyFilter}
          />
        </div>
        <div className="p-4 sm:p-5">
          {history.error && !history.data ? (
            <PanelError text={history.error} onRetry={history.reload} />
          ) : !history.data ? (
            <HistorySkeleton />
          ) : history.data.items.length === 0 ? (
            <EmptyPanel text="当前筛选与日期范围内暂无已完成练习记录。" />
          ) : (
            <div aria-busy={history.loading} className={history.loading ? "opacity-60" : "opacity-100"}>
              <ol className="grid list-none gap-2">
                {history.data.items.map((item) => (
                  <HistoryRow item={item} key={item.recordId} range={activeRange} />
                ))}
              </ol>
              <div className="mt-4">
                <StudentPagination
                  hasMore={history.data.hasMore}
                  loading={history.loading}
                  onNext={() => setHistoryPage((value) => value + 1)}
                  onPrevious={() => setHistoryPage((value) => Math.max(1, value - 1))}
                  page={history.data.page}
                  pageSize={history.data.pageSize}
                  total={history.data.total}
                />
              </div>
            </div>
          )}
        </div>
        <div className="border-t border-student-border bg-student-bg px-4 py-3 text-[11px] leading-5 text-student-muted sm:px-5">
          “全局统计详情”打开的是 Phase 3/5 的全局题目或材料统计，不是该学生个人练习回放。
          本页不会一次性加载该学生全部历史作答。
        </div>
      </TeacherCard>
    </div>
  );
}

function useStudentStatisticsResource<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const requestId = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const id = ++requestId.current;
    controllerRef.current?.abort();
    controllerRef.current = null;

    if (!path) {
      setLoading(false);
      setError("");
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    setError("");

    fetchAdminStatistics<T>(path, controller.signal)
      .then((payload) => {
        if (requestId.current !== id) return;
        setData(payload);
      })
      .catch((loadError) => {
        if (requestId.current !== id || isAbortError(loadError)) return;
        setError(statisticsErrorText(loadError, "学生统计加载失败，请稍后重试。"));
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [path, reloadToken]);

  return {
    data,
    loading,
    error,
    reload: () => setReloadToken((value) => value + 1)
  };
}

function summaryCountHint(summary: StudentPracticeSummary): string {
  const counts = new Map(summary.buckets.map((bucket) => [bucket.bucket, bucket.practiceCount]));
  const fullSet = summary.buckets.find((bucket) => bucket.bucket === "full_set");
  const independent =
    (counts.get("bas") ?? 0) +
    (counts.get("ctw") ?? 0) +
    (counts.get("rdl") ?? 0) +
    (counts.get("rap") ?? 0);
  return `独立题组 ${formatCount(independent)} · 整套 ${formatCount(
    counts.get("full_set") ?? 0
  )} 次（不同 Full Set ${formatCount(fullSet?.distinctGroupCount ?? 0)} 套） · 专项 ${formatCount(
    (counts.get("bas_grammar") ?? 0) + (counts.get("rap_category") ?? 0)
  )}`;
}

function elapsedHint(bucket: StudentPracticeBucket): string {
  if (!bucket.timedPracticeCount) {
    return bucket.untimedPracticeCount > 0
      ? `${formatCount(bucket.untimedPracticeCount)} 次练习缺少可靠耗时，不按 0 秒计算`
      : "暂无可靠耗时记录";
  }
  return bucket.untimedPracticeCount > 0
    ? `另有 ${formatCount(bucket.untimedPracticeCount)} 次缺少可靠耗时，未计入`
    : "仅汇总可靠计时记录";
}

function BucketRow({ bucket }: { bucket: StudentPracticeBucket }) {
  const label = BUCKET_LABELS[bucket.bucket] ?? bucket.bucket;
  const isInternal = bucket.bucket === "full_set_internal";
  const isFullSet = bucket.bucket === "full_set";
  const isSpecialty = bucket.kind === "specialty";
  return (
    <div className="grid gap-2 rounded-xl border border-student-border bg-white p-3 sm:grid-cols-[minmax(0,1fr)_100px_170px_220px] sm:items-center sm:gap-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-student-text">{label}</p>
        <p className="mt-0.5 text-[11px] text-student-muted">
          {isInternal
            ? "已包含在 Full Set 整套记录内，不重复加入练习题数"
            : isFullSet
              ? `已完成 ${formatCount(bucket.practiceCount)} 次 · 不同 Full Set ${formatCount(
                  bucket.distinctGroupCount
                )} 套`
              : isSpecialty
                ? "专项练习独立统计，不计入正式练习量"
                : "已完成独立逻辑题组练习"}
        </p>
      </div>
      <div>
        <p className="text-xs font-semibold tabular-nums text-student-text">
          {formatCount(bucket.practiceCount)}
        </p>
        <p className="text-[11px] text-student-muted">{isInternal ? "内部题组" : "完成次数"}</p>
      </div>
      <div>
        <p className="text-xs font-semibold tabular-nums text-student-text">
          {isInternal
            ? "不重复计时"
            : bucket.timedPracticeCount > 0
              ? formatDurationSeconds(bucket.elapsedSeconds)
              : "—"}
        </p>
        <p className="text-[11px] text-student-muted">
          {isInternal
            ? "整套耗时已计入 Full Set"
            : bucket.untimedPracticeCount > 0
              ? `${formatCount(bucket.untimedPracticeCount)} 次缺少可靠耗时`
              : "有效耗时"}
        </p>
      </div>
      <p className="text-[11px] text-student-muted">
        最近一次：{formatStudentDateTime(bucket.lastPracticedAt)}
      </p>
    </div>
  );
}

function AbilityCard({ item }: { item: StudentAbilityItem }) {
  return (
    <div className="rounded-xl border border-student-border bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-student-text">
          {studentPracticeTypeLabel(item.practiceType)}
        </p>
        <StudentSampleBadge samples={item.scoredSampleCount} unit="有效样本" />
      </div>
      {item.sampleCount === 0 ? (
        <p className="mt-3 text-sm text-student-muted">暂无练习记录</p>
      ) : item.scoredSampleCount === 0 ? (
        <p className="mt-3 text-sm text-student-muted">暂无有效成绩</p>
      ) : (
        <>
          <div className="mt-3 flex items-end justify-between gap-2">
            <p className="text-3xl font-bold tabular-nums text-student-text">
              {formatPercent(item.accuracy)}
            </p>
            <p className="text-xs text-student-muted tabular-nums">
              {formatCount(item.correctPoints)} / {formatCount(item.totalPoints)} 分
            </p>
          </div>
          <div className="mt-2">
            <TeacherAccuracyBar value={item.accuracy ?? 0} />
          </div>
        </>
      )}
      <p className="mt-3 text-[11px] text-student-muted">
        完成练习 {formatCount(item.sampleCount)} 次
      </p>
      <div className="mt-1">
        <StudentElapsedText
          elapsedSeconds={item.elapsedSeconds}
          timedCount={item.timedSampleCount}
          untimedCount={item.untimedSampleCount}
        />
      </div>
    </div>
  );
}

function FullSetAbilityBlock({ fullSet }: { fullSet: StudentFullSetAbility }) {
  return (
    <div className="mt-4 rounded-xl border border-student-border bg-student-bg p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-student-text">Full Set 整套能力</p>
          <p className="mt-1 text-[11px] leading-5 text-student-muted">
            以 student_id + full_set_id 确定首次与最近一次身份，不使用内部材料在全历史中的首次身份。
          </p>
        </div>
        <StudentSampleBadge samples={fullSet.scoredSampleCount} unit="有效整套" />
      </div>
      {fullSet.sampleCount === 0 ? (
        <p className="mt-3 text-sm text-student-muted">暂无整套完成记录</p>
      ) : (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <SmallMetric label="整套次数" value={formatCount(fullSet.sampleCount)} />
            <SmallMetric label="涉及套数" value={formatCount(fullSet.fullSetCount)} />
            <SmallMetric
              label="正确分 / 总分"
              value={`${formatCount(fullSet.correctPoints)} / ${formatCount(fullSet.totalPoints)}`}
            />
            <SmallMetric label="正确率" value={formatPercent(fullSet.accuracy)} />
          </div>
          <div className="mt-2">
            <StudentElapsedText
              elapsedSeconds={fullSet.elapsedSeconds}
              timedCount={fullSet.timedSampleCount}
              untimedCount={fullSet.untimedSampleCount}
            />
          </div>
          <div className="mt-3 grid gap-2">
            {fullSet.sets.map((set) => (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-student-border bg-white px-3 py-2"
                key={set.fullSetId}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-student-text">
                    {set.fullSetId}
                  </p>
                  <p className="text-[11px] text-student-muted">
                    样本 {formatCount(set.sampleCount)} · {formatStudentDateTime(set.lastCompletedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold tabular-nums text-student-text">
                    {formatPercent(set.accuracy)}
                  </span>
                  <span className="text-[11px] text-student-muted">
                    {formatCount(set.correctPoints)} / {formatCount(set.totalPoints)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function SmallMetric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold text-student-muted">{label}</p>
      <p className="mt-0.5 text-sm font-bold tabular-nums text-student-text">{value}</p>
    </div>
  );
}

function CategorySectionTitle({ note, title }: { note: string; title: string }) {
  return (
    <div className="mb-2">
      <h3 className="text-sm font-bold text-student-text">{title}</h3>
      <p className="mt-0.5 text-[11px] leading-5 text-student-muted">{note}</p>
    </div>
  );
}

function CategoryAbilityTable({
  emptyText,
  items
}: {
  emptyText: string;
  items: StudentCategoryAbilityItem[];
}) {
  if (items.length === 0) return <EmptyPanel text={emptyText} />;
  return (
    <div className="grid gap-2">
      {items.map((item) => (
        <div
          className="grid gap-2 rounded-xl border border-student-border bg-white p-3 sm:grid-cols-[minmax(0,1fr)_170px] sm:items-center"
          key={item.category}
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-student-text">{item.category}</p>
            <p className="mt-0.5 text-[11px] text-student-muted">
              有效样本 {formatCount(item.scoredSampleCount)} / 完成 {formatCount(item.sampleCount)}
              {" · "}
              {formatCount(item.correctPoints)} / {formatCount(item.totalPoints)} 分
              {item.timedSampleCount > 0 ? ` · ${formatDurationSeconds(item.elapsedSeconds)}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2 sm:justify-end">
            <span className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums text-student-text">
              {item.accuracy === null ? "—" : formatPercent(item.accuracy)}
            </span>
            {item.accuracy !== null ? (
              <span className="min-w-0 flex-1 sm:w-20 sm:flex-none">
                <TeacherAccuracyBar value={item.accuracy} />
              </span>
            ) : (
              <span className="text-[11px] text-student-muted">暂无有效成绩</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function SingleQuestionCategoryTable({
  emptyText,
  items,
  unitLabel
}: {
  emptyText: string;
  items: StudentSingleQuestionCategoryItem[];
  unitLabel: string;
}) {
  if (items.length === 0) return <EmptyPanel text={emptyText} />;
  return (
    <div className="grid gap-2">
      {items.map((item) => (
        <div
          className="grid gap-2 rounded-xl border border-student-border bg-white p-3 sm:grid-cols-[minmax(0,1fr)_170px] sm:items-center"
          key={item.category}
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-student-text">{item.category}</p>
            <p className="mt-0.5 text-[11px] text-student-muted">
              {unitLabel} {formatCount(item.validAnswers)} · 正确 {formatCount(item.correctAnswers)}
              {" · "}
              覆盖 {formatCount(item.sampledQuestionCount)} 题 / {formatCount(item.sampledItemCount)} 个材料
            </p>
          </div>
          <div className="flex items-center gap-2 sm:justify-end">
            <span className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums text-student-text">
              {item.accuracy === null ? "—" : formatPercent(item.accuracy)}
            </span>
            {item.accuracy !== null ? (
              <span className="min-w-0 flex-1 sm:w-20 sm:flex-none">
                <TeacherAccuracyBar value={item.accuracy} />
              </span>
            ) : (
              <span className="text-[11px] text-student-muted">暂无有效成绩</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function FullSetTypeTable({ items }: { items: StudentFullSetTypeItem[] }) {
  return (
    <div className="grid gap-2">
      {items.map((item) => (
        <div
          className="grid gap-2 rounded-xl border border-student-border bg-white p-3 sm:grid-cols-[minmax(0,1fr)_120px_150px_170px] sm:items-center"
          key={item.practiceType}
        >
          <p className="text-sm font-semibold text-student-text">
            {studentPracticeTypeLabel(item.practiceType)}
          </p>
          <p className="text-[11px] text-student-muted">
            {formatCount(item.fullSetCount)} 套 · 样本 {formatCount(item.validSampleCount)}
          </p>
          <p className="text-[11px] text-student-muted tabular-nums">
            {formatCount(item.correctPoints)} / {formatCount(item.totalPoints)} 分
          </p>
          <div className="flex items-center gap-2 sm:justify-end">
            <span className="w-12 text-right text-xs font-semibold tabular-nums text-student-text">
              {formatPercent(item.accuracy)}
            </span>
            {item.accuracy !== null ? (
              <span className="w-20">
                <TeacherAccuracyBar value={item.accuracy} />
              </span>
            ) : null}
          </div>
        </div>
      ))}
      {items.every((item) => item.fullSetCount === 0) ? (
        <p className="text-xs text-student-muted">
          暂无符合首次完成与内部题组完整性要求的 Full Set 子题型样本。
        </p>
      ) : null}
    </div>
  );
}

function FilterChips<T extends string>({
  ariaLabel,
  labels,
  onChange,
  options,
  value
}: {
  ariaLabel: string;
  labels: Record<T, string>;
  onChange: (value: T) => void;
  options: readonly T[];
  value: T;
}) {
  return (
    <div aria-label={ariaLabel} className="flex flex-wrap gap-1.5" role="group">
      {options.map((option) => (
        <button
          aria-pressed={value === option}
          className={
            value === option
              ? "inline-flex min-h-9 items-center rounded-[10px] border border-student-primary bg-student-primary px-3 py-1 text-xs font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
              : "teacher-button-secondary min-h-9 px-3 py-1 text-xs"
          }
          key={option}
          onClick={() => onChange(option)}
          type="button"
        >
          {labels[option]}
        </button>
      ))}
    </div>
  );
}

function weakItemKey(item: StudentWeakItem): string {
  return [
    item.unitKind,
    item.itemId,
    item.questionIdentity ?? "",
    item.pointIdentity ?? "",
    item.category ?? ""
  ].join("|");
}

function WeakItemRow({
  item,
  range
}: {
  item: StudentWeakItem;
  range: StatisticsRange;
}) {
  const href = weakItemHref(item, range);
  return (
    <li>
      <article className="grid gap-3 rounded-xl border border-student-border bg-white p-3 sm:grid-cols-[minmax(0,1fr)_130px_120px_130px] sm:items-center sm:gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StudentPracticeTypeBadge practiceType={item.practiceType} />
            <span className="text-[11px] font-semibold text-student-muted">
              {unitLabel(item)}
            </span>
            {item.category ? (
              <span className="text-[11px] text-student-muted">{item.category}</span>
            ) : item.unitKind === "rap_question" ? (
              <span className="inline-flex items-center rounded-full border border-student-border bg-student-bg px-2 py-0.5 text-[11px] font-semibold text-student-muted">
                未分类
              </span>
            ) : null}
          </div>
          <p className="mt-1 truncate text-sm font-semibold text-student-text" title={item.title}>
            {item.title}
          </p>
          {item.prompt ? (
            <p className="mt-0.5 line-clamp-2 text-[11px] leading-5 text-student-muted">
              {item.prompt}
            </p>
          ) : item.displayNumber ? (
            <p className="mt-0.5 text-[11px] text-student-muted">编号 {item.displayNumber}</p>
          ) : null}
        </div>
        <div>
          <div className="text-xs font-semibold text-student-text">
            <StudentAccuracy accuracy={item.accuracy} />
          </div>
          <p className="mt-1 text-[11px] text-student-muted tabular-nums">
            {formatCount(item.correctPoints)} / {formatCount(item.totalPoints)}
          </p>
        </div>
        <div>
          <StudentSampleBadge samples={item.validSamples} />
          <p className="mt-1 text-[11px] text-student-muted">
            {formatStudentDateTime(item.lastSampledAt)}
          </p>
        </div>
        <div className="sm:text-right">
          {href ? (
            <Link
              className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-student-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
              href={href}
            >
              全局题目统计
              <ExternalLink aria-hidden="true" size={13} />
            </Link>
          ) : (
            <span className="text-xs text-student-muted">无可跳转详情</span>
          )}
        </div>
      </article>
    </li>
  );
}

function unitLabel(item: StudentWeakItem): string {
  if (item.unitKind === "bas_question") return "BAS 单题";
  if (item.unitKind === "rap_question") return "RAP 单题";
  return "逻辑材料";
}

function weakItemHref(item: StudentWeakItem, range: StatisticsRange): string | null {
  if (item.unitKind === "bas_question" && item.questionIdentity) {
    return basQuestionStatisticsHref(item.itemId, item.questionIdentity, {
      context: "set",
      range
    });
  }
  if (item.unitKind === "rap_question" && item.pointIdentity) {
    return readingQuestionDetailHref(item.itemId, item.pointIdentity, {
      tab: "rap",
      range,
      source: "ranking"
    });
  }
  if (item.practiceType === "ctw" || item.practiceType === "rdl" || item.practiceType === "rap") {
    return readingMaterialDetailHref(item.itemId, {
      tab: item.practiceType as ReadingMaterialTab,
      range,
      source: "ranking"
    });
  }
  return null;
}

function HistoryRow({ item, range }: { item: StudentHistoryItem; range: StatisticsRange }) {
  const href = historyItemHref(item, range);
  return (
    <li>
      <article className="grid gap-3 rounded-xl border border-student-border bg-white p-3 sm:grid-cols-[150px_minmax(0,1fr)_150px_120px] sm:items-center sm:gap-3">
        <div>
          <p className="text-xs font-semibold tabular-nums text-student-text">
            {formatStudentDateTime(item.completedAt)}
          </p>
          <p className="mt-0.5 text-[11px] text-student-muted">
            {historyRecordKindLabel(item.recordKind)}
          </p>
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StudentPracticeTypeBadge practiceType={item.practiceType} />
            {item.displayNumber ? (
              <span className="text-[11px] text-student-muted">编号 {item.displayNumber}</span>
            ) : null}
          </div>
          <p className="mt-1 truncate text-sm font-semibold text-student-text" title={item.title}>
            {item.title}
          </p>
          {item.recordKind === "reading_full_set" ? (
            <p className="mt-0.5 text-[11px] text-student-muted">
              整套完成记录，内部子题组不在历史中重复列出
            </p>
          ) : null}
        </div>
        <div>
          <p className="text-xs font-semibold tabular-nums text-student-text">
            {item.accuracy === null ? "暂无有效成绩" : formatPercent(item.accuracy)}
          </p>
          <p className="mt-0.5 text-[11px] text-student-muted tabular-nums">
            {item.correctPoints === null || item.totalPoints === null
              ? "分数不可用"
              : `${formatCount(item.correctPoints)} / ${formatCount(item.totalPoints)} 分`}
          </p>
          <p className="mt-0.5 text-[11px] text-student-muted">
            {item.elapsedReliable && item.elapsedSeconds !== null
              ? `有效耗时 ${formatDurationSeconds(item.elapsedSeconds)}`
              : "缺少可靠耗时"}
          </p>
        </div>
        <div className="sm:text-right">
          {href ? (
            <Link
              className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-student-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
              href={href}
            >
              全局统计详情
              <ArrowRight aria-hidden="true" size={13} />
            </Link>
          ) : (
            <span className="text-xs text-student-muted">无详情链接</span>
          )}
        </div>
      </article>
    </li>
  );
}

function historyItemHref(item: StudentHistoryItem, range: StatisticsRange): string | null {
  if (item.recordKind === "bas_formal" && item.itemId) {
    return basSetStatisticsHref(item.itemId, { range });
  }
  if (item.recordKind === "reading_independent" && item.itemId) {
    if (item.practiceType === "ctw" || item.practiceType === "rdl" || item.practiceType === "rap") {
      return readingMaterialDetailHref(item.itemId, {
        tab: item.practiceType as ReadingMaterialTab,
        range,
        source: "ranking"
      });
    }
  }
  if (item.recordKind === "reading_full_set" && item.fullSetId && item.fullSetValid) {
    return readingFullSetDetailHref(item.fullSetId, { range });
  }
  if (item.recordKind === "bas_grammar" && item.category) {
    return basGrammarCategoryHref(item.category, range);
  }
  if (item.recordKind === "rap_category" && item.category) {
    return readingCategoryHref({
      tab: "rap",
      dimension: "question_category",
      category: item.category,
      range
    });
  }
  return null;
}

function SummarySkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="status" aria-label="正在加载学生练习概览">
      {Array.from({ length: 4 }, (_, index) => (
        <div className="rounded-xl border border-student-border bg-white p-4" key={index}>
          <TeacherSkeleton className="h-3 w-24" />
          <TeacherSkeleton className="mt-3 h-7 w-20" />
          <TeacherSkeleton className="mt-2 h-3 w-32" />
        </div>
      ))}
    </div>
  );
}

function AbilitySkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="status" aria-label="正在加载学生能力">
      {Array.from({ length: 4 }, (_, index) => (
        <div className="rounded-xl border border-student-border bg-white p-4" key={index}>
          <TeacherSkeleton className="h-4 w-16" />
          <TeacherSkeleton className="mt-3 h-8 w-24" />
          <TeacherSkeleton className="mt-2 h-3 w-32" />
        </div>
      ))}
    </div>
  );
}

function CategoriesSkeleton() {
  return (
    <div className="grid gap-3" role="status" aria-label="正在加载专项能力">
      {Array.from({ length: 3 }, (_, index) => (
        <div className="rounded-xl border border-student-border bg-white p-4" key={index}>
          <TeacherSkeleton className="h-4 w-32" />
          <TeacherSkeleton className="mt-2 h-3 w-64" />
        </div>
      ))}
    </div>
  );
}

function WeakSkeleton() {
  return (
    <div className="grid gap-2" role="status" aria-label="正在加载个人薄弱题">
      {Array.from({ length: 3 }, (_, index) => (
        <div className="rounded-xl border border-student-border bg-white p-4" key={index}>
          <TeacherSkeleton className="h-4 w-1/2" />
          <TeacherSkeleton className="mt-2 h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}

function HistorySkeleton() {
  return (
    <div className="grid gap-2" role="status" aria-label="正在加载个人练习历史">
      {Array.from({ length: 4 }, (_, index) => (
        <div className="rounded-xl border border-student-border bg-white p-4" key={index}>
          <TeacherSkeleton className="h-4 w-2/3" />
          <TeacherSkeleton className="mt-2 h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}
