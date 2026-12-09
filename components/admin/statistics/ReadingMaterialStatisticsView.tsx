"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays } from "lucide-react";
import {
  TeacherCard,
  TeacherSectionTitle,
  TeacherSkeleton
} from "@/components/teacher/TeacherUI";
import {
  fetchAdminStatistics,
  isAbortError,
  statisticsErrorText
} from "@/lib/adminStatistics/client.ts";
import {
  formatCount,
  formatDurationSeconds,
  formatIsoDate
} from "@/lib/adminStatistics/format.ts";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range.ts";
import { READING_TAB_META } from "@/lib/adminStatistics/reading.ts";
import {
  readingCategoryHref,
  readingHomeHref,
  readingMaterialDetailApiPath,
  readingMaterialDetailHref,
  readingQuestionDetailHref
} from "@/lib/adminStatistics/readingRoutes.ts";
import type {
  ReadingCategoryDimension,
  ReadingMaterialDetailResponse,
  ReadingMaterialPointItem,
  ReadingMaterialTab
} from "@/lib/adminStatistics/readingTypes.ts";
import type {
  StatisticsRange,
  StatisticsRangeKind
} from "@/lib/adminStatistics/types.ts";
import {
  AccuracyDisplay,
  EmptyPanel,
  PanelError,
  StatisticsSkeletonRows
} from "./BasStatisticsUI";
import {
  ReadingDetailNote,
  ReadingMetric,
  ReadingPointSampleBadge,
  ReadingTypeBadge
} from "./ReadingDetailUI";
import { StatisticsRangePicker } from "./StatisticsRangePicker";

const ALL_TIME: StatisticsRange = {
  kind: "all",
  from: null,
  to: null,
  label: "全部时间"
};

export function ReadingMaterialStatisticsView({
  category,
  categoryPages,
  dimension,
  homePages,
  homeSearch,
  initialRange,
  itemId,
  source,
  tab
}: {
  category: string | null;
  categoryPages: number;
  dimension: ReadingCategoryDimension | null;
  homePages: number;
  homeSearch: string;
  initialRange: {
    kind: StatisticsRangeKind;
    from: string | null;
    to: string | null;
  };
  itemId: string;
  source: "ranking" | "category";
  tab: ReadingMaterialTab;
}) {
  const [rangeKind, setRangeKind] = useState<StatisticsRangeKind>(initialRange.kind);
  const [customFrom, setCustomFrom] = useState(initialRange.from ?? "");
  const [customTo, setCustomTo] = useState(initialRange.to ?? "");
  const [data, setData] = useState<ReadingMaterialDetailResponse | null>(null);
  const [resolvedRange, setResolvedRange] = useState<StatisticsRange>(ALL_TIME);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const requestId = useRef(0);

  const resolution = useMemo(
    () => resolveStatisticsRange({ kind: rangeKind, from: customFrom, to: customTo }),
    [customFrom, customTo, rangeKind]
  );
  const requestedRange = resolution.range;
  const activeRange = requestedRange ?? resolvedRange;
  const home = useMemo(
    () => ({ search: homeSearch, pages: homePages }),
    [homePages, homeSearch]
  );
  const categoryContext = source === "category" && category && dimension;

  useEffect(() => {
    const id = ++requestId.current;
    if (!requestedRange || resolution.error) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setData(null);

    fetchAdminStatistics<ReadingMaterialDetailResponse>(
      readingMaterialDetailApiPath({ itemId, tab, range: requestedRange }),
      controller.signal
    )
      .then((payload) => {
        if (requestId.current !== id) return;
        setData(payload);
        setResolvedRange(payload.range);
      })
      .catch((loadError) => {
        if (requestId.current !== id || isAbortError(loadError)) return;
        setError(
          statisticsErrorText(loadError, "阅读材料统计加载失败，请稍后重试。")
        );
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [itemId, tab, requestedRange, resolution.error, reloadToken]);

  useEffect(() => {
    if (typeof window === "undefined" || !requestedRange) return;
    const href = readingMaterialDetailHref(itemId, {
      tab,
      range: requestedRange,
      source,
      home,
      category,
      dimension,
      categoryPages
    });
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== href) window.history.replaceState(null, "", href);
  }, [
    category,
    categoryPages,
    dimension,
    home,
    itemId,
    requestedRange,
    source,
    tab
  ]);

  const backHref = categoryContext && category && dimension
    ? readingCategoryHref({
        tab,
        dimension,
        category,
        range: activeRange,
        home,
        categoryPages
      })
    : readingHomeHref({ tab, range: activeRange, search: homeSearch, pages: homePages });
  const backLabel = categoryContext ? "返回分类排行" : "返回阅读统计";
  const material = data?.material;
  const overview = data?.overview;
  const meta = READING_TAB_META[tab];

  return (
    <div className="reading-theme grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-student-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
          href={backHref}
        >
          <ArrowLeft aria-hidden="true" size={16} />
          {backLabel}
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-student-border bg-white px-3 py-1.5 text-xs font-semibold text-student-muted">
          <CalendarDays aria-hidden="true" size={14} />
          统计范围：{requestedRange?.label ?? resolvedRange.label}
        </span>
      </div>

      <TeacherCard className="p-4">
        <StatisticsRangePicker
          customFrom={customFrom}
          customTo={customTo}
          error={resolution.error ?? undefined}
          onCustomFromChange={setCustomFrom}
          onCustomToChange={setCustomTo}
          onRangeKindChange={setRangeKind}
          onReset={() => {
            setRangeKind("all");
            setCustomFrom("");
            setCustomTo("");
          }}
          rangeKind={rangeKind}
          showReset={rangeKind !== "all"}
        />
        <p className="mt-3 text-xs leading-5 text-student-muted">
          首次身份在全历史中按学生与逻辑材料确定，独立材料练习和 Full Set 内对应子题组统一去重，然后才应用时间范围。
          RAP 专项练习与错题订正不纳入材料首次口径。
        </p>
      </TeacherCard>

      {error ? (
        <PanelError text={error} onRetry={() => setReloadToken((value) => value + 1)} />
      ) : null}

      <TeacherCard className="overflow-hidden p-0">
        <div className="border-b border-student-border px-4 py-5 sm:px-6">
          {loading && !data ? (
            <MaterialHeaderSkeleton />
          ) : material ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <ReadingTypeBadge tab={tab} />
                <p className="text-sm font-semibold text-student-primary">
                  {meta.name} · 材料统计
                </p>
              </div>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-student-text">
                {material.title}
              </h2>
              <p className="mt-2 text-sm text-student-muted">
                编号 {material.displayNumber} · 首次出现 {formatIsoDate(material.firstSeenDate)}
                {material.category ? ` · 分类 ${material.category}` : ""}
                {material.materialType ? ` · 材料类型 ${material.materialType}` : ""}
              </p>
              {material.instruction ? (
                <p className="mt-1 text-xs text-student-muted">{material.instruction}</p>
              ) : null}
              <p className="mt-1 text-xs text-student-muted">
                题目 {formatCount(material.questionCount)} · 计分点 {formatCount(material.scoringPointCount)}
              </p>
            </>
          ) : (
            <p className="text-sm text-student-muted">材料信息不可用。</p>
          )}
        </div>

        <div className="p-4 sm:p-5">
          {loading && !data ? (
            <OverviewSkeleton />
          ) : overview ? (
            <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-6">
              <div>
                <p className="text-[11px] font-semibold text-student-muted">首次练习正确率</p>
                <div className="mt-2">
                  <AccuracyDisplay
                    accuracy={overview.firstAccuracy}
                    sampleLabel={`${formatCount(overview.firstValidStudents)} 人首次有效成绩`}
                    tone="compact"
                  />
                </div>
              </div>
              <ReadingMetric
                label="首次练习平均耗时"
                note={
                  overview.firstTimedStudents > 0
                    ? `${formatCount(overview.firstTimedStudents)} 人有有效耗时`
                    : "暂无有效耗时"
                }
                value={formatDurationSeconds(overview.firstAverageElapsedSeconds)}
              />
              <ReadingMetric
                label="首次有效学生"
                note={`首次样本 ${formatCount(overview.firstSampleStudents)} 人`}
                value={`${formatCount(overview.firstValidStudents)} 人`}
              />
              <ReadingMetric
                label="全部练习独立学生"
                note="选择的范围内完成正式练习"
                value={`${formatCount(overview.participantCount)} 人`}
              />
              <ReadingMetric
                label="全部练习次数"
                note="独立材料与 Full Set 子题组合计"
                value={formatCount(overview.practiceCount)}
              />
              <ReadingMetric
                label="当前题目样本"
                note="下方单题/填空首次有效样本"
                value={`${formatCount(data?.points.filter((point) => point.validAnswers > 0).length ?? 0)} 个计分点`}
              />
            </div>
          ) : null}
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-student-border px-4 py-4 sm:px-5">
          <div>
            <TeacherSectionTitle>材料内单题表现</TeacherSectionTitle>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-student-muted">
              按原始题目/填空顺序展示全部计分点，包括没有有效统计样本的题目。正确率只使用该材料每名学生历史首次练习中的对应作答，不用后续练习补齐。
            </p>
          </div>
          <span className="text-xs font-semibold text-student-muted">
            {data ? `共 ${formatCount(data.points.length)} 个计分点` : "—"}
          </span>
        </div>

        <div className="p-4 sm:p-5">
          {loading && !data ? (
            <StatisticsSkeletonRows rows={6} />
          ) : data && data.points.length === 0 ? (
            <EmptyPanel text="该材料暂无可展示的题目或填空。" />
          ) : data ? (
            <ol className="grid list-none gap-2.5">
              {data.points.map((point) => (
                <MaterialPointRow
                  category={category}
                  categoryPages={categoryPages}
                  dimension={dimension}
                  homePages={homePages}
                  homeSearch={homeSearch}
                  itemId={itemId}
                  key={point.pointIdentity}
                  point={point}
                  range={data.range}
                  source={source}
                  tab={tab}
                />
              ))}
            </ol>
          ) : (
            <EmptyPanel text="材料统计暂不可用。" />
          )}

          {data ? (
            <ReadingDetailNote>
              材料整体表现只使用每名学生历史首次完整练习；全部练习独立学生和次数来自独立材料与 Full Set 子题组的正式提交。
              首次样本多于首次有效成绩时，说明部分首次练习没有完整有效成绩，但不会改用后续练习。
            </ReadingDetailNote>
          ) : null}
        </div>
      </TeacherCard>
    </div>
  );
}

function MaterialPointRow({
  category,
  categoryPages,
  dimension,
  homePages,
  homeSearch,
  itemId,
  point,
  range,
  source,
  tab
}: {
  category: string | null;
  categoryPages: number;
  dimension: ReadingCategoryDimension | null;
  homePages: number;
  homeSearch: string;
  itemId: string;
  point: ReadingMaterialPointItem;
  range: StatisticsRange;
  source: "ranking" | "category";
  tab: ReadingMaterialTab;
}) {
  const href = readingQuestionDetailHref(itemId, point.pointIdentity, {
    tab,
    range,
    source,
    home: { search: homeSearch, pages: homePages },
    category,
    dimension,
    categoryPages
  });
  return (
    <li>
      <Link
        aria-label={`查看${point.label}的阅读单题详情`}
        className="grid gap-3 rounded-xl border border-student-border bg-white p-3.5 transition hover:border-student-primary-border hover:shadow-[0_5px_18px_rgba(52,127,220,0.07)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30 xl:grid-cols-[82px_minmax(0,1fr)_220px_210px_24px] xl:items-center"
        href={href}
      >
        <div className="flex items-center justify-between gap-2 xl:block">
          <span className="inline-flex min-h-9 items-center justify-center rounded-xl bg-student-primary-soft px-2.5 text-xs font-bold tabular-nums text-student-primary">
            {point.label}
          </span>
          <div className="mt-1.5 xl:mt-2">
            <ReadingPointSampleBadge state={point.sampleState} />
          </div>
        </div>

        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-semibold leading-6 text-student-text">
            {point.prompt || "题目原文暂不可用"}
          </p>
          <p className="mt-1.5 text-xs leading-5 text-student-muted">
            <span className="font-semibold text-student-text">正确答案：</span>
            {point.correctAnswerLabel || "—"}
            {point.questionCategory ? ` · ${point.questionCategory}` : ""}
          </p>
          <p className="mt-1 text-[11px] text-student-muted">
            有效作答学生 {formatCount(point.studentCount)} 人 · 有效样本 {formatCount(point.validAnswers)}
            {point.unansweredAnswers > 0 ? ` · 未作答 ${formatCount(point.unansweredAnswers)}` : ""}
            {point.ungradedAnswers > 0 ? ` · 未评分 ${formatCount(point.ungradedAnswers)}` : ""}
            {point.missingAnswers > 0 ? ` · 缺失作答 ${formatCount(point.missingAnswers)}` : ""}
          </p>
        </div>

        <div>
          {point.accuracy === null ? (
            <p className="text-sm font-semibold text-student-muted">
              {point.sampleState === "no-records"
                ? "暂无首次练习记录"
                : point.sampleState === "missing-answers"
                  ? "首次练习缺少对应作答"
                  : "暂无有效评分作答"}
            </p>
          ) : (
            <AccuracyDisplay
              accuracy={point.accuracy}
              sampleLabel={`${formatCount(point.validAnswers)} 次有效作答`}
              tone="compact"
            />
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 text-[11px] text-student-muted xl:grid-cols-3">
          <div>
            <p className="text-sm font-bold tabular-nums text-student-text">
              {formatCount(point.correctAnswers)}
            </p>
            <p>正确</p>
          </div>
          <div>
            <p className="text-sm font-bold tabular-nums text-student-error">
              {formatCount(point.wrongAnswers)}
            </p>
            <p>错误</p>
          </div>
          <div>
            <p className="text-sm font-bold tabular-nums text-student-text">
              {formatCount(point.validAnswers)}
            </p>
            <p>有效样本</p>
          </div>
        </div>

        <ArrowRight
          aria-hidden="true"
          className="hidden text-student-primary xl:block xl:justify-self-end"
          size={16}
        />
      </Link>
    </li>
  );
}

function MaterialHeaderSkeleton() {
  return (
    <div className="grid gap-2" role="status" aria-label="正在加载材料信息">
      <TeacherSkeleton className="h-4 w-24" />
      <TeacherSkeleton className="h-7 w-2/3" />
      <TeacherSkeleton className="h-4 w-1/2" />
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div
      aria-label="正在加载材料总览"
      className="grid gap-5 sm:grid-cols-2 xl:grid-cols-6"
      role="status"
    >
      {Array.from({ length: 6 }, (_, index) => (
        <div className="grid gap-2" key={index}>
          <TeacherSkeleton className="h-3 w-24" />
          <TeacherSkeleton className="h-6 w-20" />
          <TeacherSkeleton className="h-3 w-28" />
        </div>
      ))}
    </div>
  );
}
