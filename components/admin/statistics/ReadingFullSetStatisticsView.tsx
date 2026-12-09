"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CalendarDays } from "lucide-react";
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
import { formatCount, formatIsoDate } from "@/lib/adminStatistics/format.ts";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range.ts";
import { READING_TAB_META } from "@/lib/adminStatistics/reading.ts";
import {
  readingFullSetDetailApiPath,
  readingFullSetDetailHref,
  readingHomeHref
} from "@/lib/adminStatistics/readingRoutes.ts";
import type {
  ReadingFullSetDetailGroup,
  ReadingFullSetDetailResponse,
  ReadingFullSetTypePerformance,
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
  ReadingTypeBadge
} from "./ReadingDetailUI";
import { StatisticsRangePicker } from "./StatisticsRangePicker";

const ALL_TIME: StatisticsRange = {
  kind: "all",
  from: null,
  to: null,
  label: "全部时间"
};

const TYPE_ORDER: ReadingMaterialTab[] = ["ctw", "rdl", "rap"];

export function ReadingFullSetStatisticsView({
  fullSetId,
  homePages,
  homeSearch,
  initialRange
}: {
  fullSetId: string;
  homePages: number;
  homeSearch: string;
  initialRange: {
    kind: StatisticsRangeKind;
    from: string | null;
    to: string | null;
  };
}) {
  const [rangeKind, setRangeKind] = useState<StatisticsRangeKind>(initialRange.kind);
  const [customFrom, setCustomFrom] = useState(initialRange.from ?? "");
  const [customTo, setCustomTo] = useState(initialRange.to ?? "");
  const [data, setData] = useState<ReadingFullSetDetailResponse | null>(null);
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

    fetchAdminStatistics<ReadingFullSetDetailResponse>(
      readingFullSetDetailApiPath({ fullSetId, range: requestedRange }),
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
          statisticsErrorText(loadError, "Full Set 统计加载失败，请稍后重试。")
        );
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [fullSetId, requestedRange, resolution.error, reloadToken]);

  useEffect(() => {
    if (typeof window === "undefined" || !requestedRange) return;
    const href = readingFullSetDetailHref(fullSetId, {
      range: requestedRange,
      home
    });
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== href) window.history.replaceState(null, "", href);
  }, [fullSetId, home, requestedRange]);

  const backHref = readingHomeHref({
    tab: "full-set",
    range: activeRange,
    search: homeSearch,
    pages: homePages
  });
  const fullSet = data?.fullSet;
  const overview = data?.overview;
  const types = data?.types ?? [];
  const groups = data?.groups ?? [];
  const moduleOne = groups.filter((group) => group.module === "m1");
  const moduleTwo = groups.filter((group) => group.module === "m2");

  return (
    <div className="reading-theme grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-student-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
          href={backHref}
        >
          <ArrowLeft aria-hidden="true" size={16} />
          返回阅读统计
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
          首次完整 Full Set 身份按学生与逻辑套题在全历史中确定，再应用时间范围；不使用后续 Full Set 或独立材料练习补齐首次记录。
        </p>
      </TeacherCard>

      {error ? (
        <PanelError text={error} onRetry={() => setReloadToken((value) => value + 1)} />
      ) : null}

      <TeacherCard className="overflow-hidden p-0">
        <div className="border-b border-student-border px-4 py-5 sm:px-6">
          {loading && !data ? (
            <FullSetHeaderSkeleton />
          ) : fullSet ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-student-primary-border bg-student-primary-soft px-2.5 py-1 text-[11px] font-semibold text-student-primary">
                  Full Set
                </span>
                <p className="text-sm font-semibold text-student-primary">整套统计详情</p>
              </div>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-student-text">
                {fullSet.title}
              </h2>
              <p className="mt-2 text-sm text-student-muted">
                逻辑 Full Set ID {fullSet.fullSetId}
                {fullSet.occurrenceDate ? ` · 来源日期 ${formatIsoDate(fullSet.occurrenceDate)}` : ""}
                {fullSet.sourceLabel ? ` · 来源标识 ${fullSet.sourceLabel}` : ""}
              </p>
            </>
          ) : (
            <p className="text-sm text-student-muted">Full Set 信息不可用。</p>
          )}
        </div>

        <div className="p-4 sm:p-5">
          {loading && !data ? (
            <OverviewSkeleton />
          ) : overview ? (
            <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-5">
              <div>
                <p className="text-[11px] font-semibold text-student-muted">
                  首次完整练习正确率
                </p>
                <div className="mt-2">
                  <AccuracyDisplay
                    accuracy={overview.firstAccuracy}
                    sampleLabel={`${formatCount(overview.firstValidStudents)} 人首次有效成绩`}
                    tone="compact"
                  />
                </div>
              </div>
              <ReadingMetric
                label="首次有效学生"
                note={`首次样本 ${formatCount(overview.firstSampleStudents)} 人`}
                value={`${formatCount(overview.firstValidStudents)} 人`}
              />
              <ReadingMetric
                label="全部完整练习独立学生"
                note="所选范围内完成整套练习"
                value={`${formatCount(overview.participantCount)} 人`}
              />
              <ReadingMetric
                label="全部完整练习次数"
                note="完整 Full Set 提交次数"
                value={formatCount(overview.practiceCount)}
              />
              <ReadingMetric
                label="子题型"
                note="CTW / RDL / RAP"
                value={`${formatCount(types.length)} 类`}
              />
            </div>
          ) : null}
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="border-b border-student-border px-4 py-4 sm:px-5">
          <TeacherSectionTitle>子题型表现</TeacherSectionTitle>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-student-muted">
            使用每名学生首次完整 Full Set 内部的实际子题组记录。子题型只有在题组身份、数量、重复检查和实际分值全部通过时才计入；缺失记录不会被后续练习补齐。
          </p>
        </div>
        <div className="p-4 sm:p-5">
          {loading && !data ? (
            <StatisticsSkeletonRows rows={3} />
          ) : data ? (
            <div className="grid gap-3 md:grid-cols-3">
              {TYPE_ORDER.map((type) => (
                <TypePerformanceCard
                  key={type}
                  performance={types.find((row) => row.practiceType === type)}
                  type={type}
                />
              ))}
            </div>
          ) : (
            <EmptyPanel text="子题型统计暂不可用。" />
          )}
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-student-border px-4 py-4 sm:px-5">
          <div>
            <TeacherSectionTitle>Module 1 / Module 2 题组表现</TeacherSectionTitle>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-student-muted">
              按来源模块和原始出现顺序展示全部预期题组；只统计首次完整 Full Set 内身份与分值一致的题组记录。
            </p>
          </div>
          <span className="text-xs font-semibold text-student-muted">
            {data ? `共 ${formatCount(groups.length)} 个题组` : "—"}
          </span>
        </div>
        <div className="p-4 sm:p-5">
          {loading && !data ? (
            <StatisticsSkeletonRows rows={6} />
          ) : data && groups.length === 0 ? (
            <EmptyPanel text="当前 Full Set 暂无可展示的题组记录。" />
          ) : data ? (
            <div className="grid gap-6">
              <ModuleGroupSection groups={moduleOne} moduleLabel="Module 1" />
              <ModuleGroupSection groups={moduleTwo} moduleLabel="Module 2" />
            </div>
          ) : (
            <EmptyPanel text="题组统计暂不可用。" />
          )}

          {data ? (
            <div className="mt-5 grid gap-2">
              <ReadingDetailNote>
                子题型汇总沿用 Phase 4 完整性规则：occurrence_id、item_id、practice_type 一致，题组身份与数量完整，无重复，且实际分值与预期分值一致。任一条件不满足时，该学生该子题型不计入汇总。
              </ReadingDetailNote>
              <ReadingDetailNote>
                Full Set 墙钟时间不展示为练习耗时；本页也不提供跳转到全局材料详情，避免把 Full Set 内部题组口径静默切换为全局材料首次练习口径。
              </ReadingDetailNote>
            </div>
          ) : null}
        </div>
      </TeacherCard>
    </div>
  );
}

function TypePerformanceCard({
  performance,
  type
}: {
  performance: ReadingFullSetTypePerformance | undefined;
  type: ReadingMaterialTab;
}) {
  const studentCount = performance?.studentCount ?? 0;
  const accuracy = performance?.accuracy ?? null;
  return (
    <div className="rounded-xl border border-student-border bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <ReadingTypeBadge tab={type} />
        {studentCount === 0 ? (
          <span className="inline-flex items-center rounded-full border border-student-border bg-student-bg px-2 py-0.5 text-[10px] font-semibold text-student-muted">
            暂无样本
          </span>
        ) : studentCount < 5 ? (
          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
            样本不足
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-sm font-semibold text-student-text">
        {READING_TAB_META[type].name}
      </p>
      <div className="mt-3">
        {accuracy === null ? (
          <p className="text-sm font-semibold text-student-muted">暂无有效子题组成绩</p>
        ) : (
          <AccuracyDisplay
            accuracy={accuracy}
            sampleLabel={`${formatCount(studentCount)} 人有效子题组`}
          />
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-student-muted">
        <span>有效学生 {formatCount(studentCount)} 人</span>
        <span>正确 / 总分 {formatCount(performance?.correctPoints)} / {formatCount(performance?.totalPoints)}</span>
      </div>
      {studentCount > 0 && studentCount < 5 ? (
        <p className="mt-2 text-[11px] text-amber-700">
          有效学生不足 5 人，仅展示样本，不参与排名门槛判断。
        </p>
      ) : null}
    </div>
  );
}

function ModuleGroupSection({
  groups,
  moduleLabel
}: {
  groups: ReadingFullSetDetailGroup[];
  moduleLabel: string;
}) {
  if (groups.length === 0) {
    return (
      <section className="grid gap-2">
        <h3 className="text-sm font-bold text-student-text">{moduleLabel}</h3>
        <EmptyPanel text={`${moduleLabel} 暂无可展示的题组。`} />
      </section>
    );
  }
  const expectedPoints = groups.reduce((sum, group) => sum + group.expectedPoints, 0);
  return (
    <section className="grid gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-student-text">{moduleLabel}</h3>
        <p className="text-[11px] text-student-muted">
          {formatCount(groups.length)} 个题组 · 预期计分 {formatCount(expectedPoints)}
        </p>
      </div>
      <ol className="grid list-none gap-2">
        {groups.map((group) => (
          <ModuleGroupRow group={group} key={group.occurrenceId} />
        ))}
      </ol>
    </section>
  );
}

function ModuleGroupRow({ group }: { group: ReadingFullSetDetailGroup }) {
  const noSamples = group.firstSetStudents === 0;
  const typeIncomplete = !noSamples && group.typeValidStudents === 0;
  const groupIncomplete = !noSamples && group.typeValidStudents > 0 && group.validStudents === 0;
  return (
    <li className="grid gap-3 rounded-xl border border-student-border bg-white p-3.5 xl:grid-cols-[76px_minmax(0,1fr)_220px_190px] xl:items-center">
      <div>
        <span className="inline-flex min-h-9 items-center justify-center rounded-xl bg-student-primary-soft px-2 text-xs font-bold tabular-nums text-student-primary">
          {group.module.toUpperCase()} · {group.sourceOrder}
        </span>
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <ReadingTypeBadge tab={group.practiceType} />
          <p className="min-w-0 truncate text-sm font-semibold text-student-text" title={group.title}>
            {group.title}
          </p>
        </div>
        <p className="mt-1 text-[11px] text-student-muted">
          编号 {group.displayNumber} · 来源题号 Q{group.sourceQuestionStart}–Q{group.sourceQuestionEnd}
          · 预期计分 {formatCount(group.expectedPoints)}
        </p>
        <p className="mt-1 text-[11px] text-student-muted">
          首次套题样本 {formatCount(group.firstSetStudents)} 人 · 该子题型完整样本 {formatCount(group.typeValidStudents)} 人
          · 本题组有效学生 {formatCount(group.validStudents)} 人
        </p>
      </div>
      <div>
        {noSamples || typeIncomplete || groupIncomplete ? (
          <p className="text-sm font-semibold text-student-muted">
            {noSamples
              ? "当前范围无首次完整 Full Set"
              : typeIncomplete
                ? "首练题组不完整，暂无有效样本"
                : "本题组无有效题组样本"}
          </p>
        ) : (
          <AccuracyDisplay
            accuracy={group.accuracy}
            sampleLabel={`${formatCount(group.validStudents)} 人有效题组`}
          />
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 text-[11px] text-student-muted">
        <div>
          <p className="text-sm font-bold tabular-nums text-student-text">
            {formatCount(group.correctPoints)}
          </p>
          <p>正确得分</p>
        </div>
        <div>
          <p className="text-sm font-bold tabular-nums text-student-text">
            {formatCount(group.totalPoints)}
          </p>
          <p>有效总分</p>
        </div>
      </div>
    </li>
  );
}

function FullSetHeaderSkeleton() {
  return (
    <div className="grid gap-2" role="status" aria-label="正在加载 Full Set 信息">
      <TeacherSkeleton className="h-4 w-24" />
      <TeacherSkeleton className="h-7 w-2/3" />
      <TeacherSkeleton className="h-4 w-1/2" />
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div
      aria-label="正在加载 Full Set 总览"
      className="grid gap-5 sm:grid-cols-2 xl:grid-cols-5"
      role="status"
    >
      {Array.from({ length: 5 }, (_, index) => (
        <div className="grid gap-2" key={index}>
          <TeacherSkeleton className="h-3 w-24" />
          <TeacherSkeleton className="h-6 w-20" />
          <TeacherSkeleton className="h-3 w-28" />
        </div>
      ))}
    </div>
  );
}
