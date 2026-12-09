"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays
} from "lucide-react";
import {
  TeacherCard,
  TeacherSectionTitle,
  TeacherSkeleton
} from "@/components/teacher/TeacherUI";
import {
  fetchAdminStatistics,
  isAbortError,
  rangeQueryString,
  statisticsErrorText
} from "@/lib/adminStatistics/client.ts";
import {
  formatCount,
  formatDurationSeconds,
  formatIsoDate
} from "@/lib/adminStatistics/format.ts";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range.ts";
import {
  basQuestionStatisticsHref,
  basSetStatisticsHref,
  basStatisticsHomeHref
} from "@/lib/adminStatistics/routes.ts";
import type {
  BasSetDetailResponse,
  BasSetQuestionItem,
  BasSetQuestionSampleState,
  StatisticsRange,
  StatisticsRangeKind
} from "@/lib/adminStatistics/types.ts";
import {
  AccuracyDisplay,
  EmptyPanel,
  PanelError,
  StatisticsSkeletonRows
} from "./BasStatisticsUI";
import { StatisticsRangePicker } from "./StatisticsRangePicker";

const ALL_TIME: StatisticsRange = {
  kind: "all",
  from: null,
  to: null,
  label: "全部时间"
};

export function BasSetStatisticsView({
  homeReturn,
  initialRange,
  itemId
}: {
  homeReturn: { search: string; pages: number } | null;
  initialRange: {
    kind: StatisticsRangeKind;
    from: string | null;
    to: string | null;
  };
  itemId: string;
}) {
  const [rangeKind, setRangeKind] = useState<StatisticsRangeKind>(
    initialRange.kind
  );
  const [customFrom, setCustomFrom] = useState(initialRange.from ?? "");
  const [customTo, setCustomTo] = useState(initialRange.to ?? "");
  const [data, setData] = useState<BasSetDetailResponse | null>(null);
  const [resolvedRange, setResolvedRange] = useState<StatisticsRange>(ALL_TIME);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const resolution = useMemo(
    () => resolveStatisticsRange({ kind: rangeKind, from: customFrom, to: customTo }),
    [customFrom, customTo, rangeKind]
  );
  const requestedRange = resolution.range;
  const activeRange = requestedRange ?? resolvedRange;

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

    fetchAdminStatistics<BasSetDetailResponse>(
      `/api/admin/statistics/bas/sets/${encodeURIComponent(itemId)}?${rangeQueryString(requestedRange)}`,
      controller.signal
    )
      .then((payload) => {
        if (requestId.current !== id) return;
        setData(payload);
        setResolvedRange(payload.range);
      })
      .catch((loadError) => {
        if (requestId.current !== id || isAbortError(loadError)) return;
        setError(statisticsErrorText(loadError, "套题统计加载失败，请稍后重试。"));
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [itemId, requestedRange, resolution.error, reloadToken]);

  useEffect(() => {
    if (typeof window === "undefined" || !requestedRange) return;
    const href = basSetStatisticsHref(itemId, {
      range: requestedRange,
      home: homeReturn ?? undefined
    });
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== href) window.history.replaceState(null, "", href);
  }, [homeReturn, itemId, requestedRange]);

  const backHref = basStatisticsHomeHref({
    range: activeRange,
    search: homeReturn?.search,
    pages: homeReturn?.pages
  });
  const set = data?.set;
  const overview = data?.overview;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-student-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
          href={backHref}
        >
          <ArrowLeft aria-hidden="true" size={16} />
          返回 BAS 统计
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
          正确率与平均耗时只使用每名学生对这一逻辑套题的历史首次正式练习；首次身份在时间筛选之前固定，不会因为首次成绩或耗时缺失而改用后续练习。
        </p>
      </TeacherCard>

      {error ? (
        <PanelError text={error} onRetry={() => setReloadToken((value) => value + 1)} />
      ) : null}

      <TeacherCard className="overflow-hidden p-0">
        <div className="border-b border-student-border px-4 py-5 sm:px-6">
          {loading && !data ? (
            <SetHeaderSkeleton />
          ) : set ? (
            <>
              <p className="text-sm font-semibold text-student-primary">BAS 套题统计</p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-student-text">
                {set.title}
              </h2>
              <p className="mt-2 text-sm text-student-muted">
                编号 {set.displayNumber ?? "—"} · 首次出现 {formatIsoDate(set.firstSeenDate)}
                {set.canonicalSetId ? ` · 来源套题 ${set.canonicalSetId}` : ""}
              </p>
            </>
          ) : (
            <p className="text-sm text-student-muted">套题信息不可用。</p>
          )}
        </div>

        <div className="p-4 sm:p-5">
          {loading && !data ? (
            <OverviewSkeleton />
          ) : overview ? (
            <OverviewGrid overview={overview} setTitle={set?.title ?? itemId} />
          ) : null}
          {data ? (
            <p className="mt-3 text-xs leading-5 text-student-muted">
              参与学生与练习次数按所选范围内的全部正式套题练习统计；首次有效成绩学生 {formatCount(overview?.firstValidStudents)} 人
              {overview && overview.firstSampleStudents > overview.firstValidStudents
                ? `（首次样本 ${formatCount(overview.firstSampleStudents)} 人，部分首次成绩不可用）`
                : ""}
              。语法专项与错题订正不计入本页正式套题口径。
            </p>
          ) : null}
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-student-border px-4 py-4 sm:px-5">
          <div>
            <TeacherSectionTitle>单题统计列表</TeacherSectionTitle>
            <p className="mt-1 text-xs leading-5 text-student-muted">
              按原题序展示全部题目，包括没有作答记录的题目；正确率基于本套题每名学生历史首次正式练习中的对应题目作答。
            </p>
          </div>
          <span className="text-xs font-semibold text-student-muted">
            {data ? `共 ${formatCount(data.questions.length)} 题` : "—"}
          </span>
        </div>

        <div className="p-4 sm:p-5">
          {loading && !data ? (
            <StatisticsSkeletonRows rows={6} />
          ) : data && data.questions.length === 0 ? (
            <EmptyPanel text="该套题暂无可展示的题目。" />
          ) : data ? (
            <ol className="grid list-none gap-2.5">
              {data.questions.map((question) => (
                <SetQuestionRow
                  homeReturn={homeReturn}
                  itemId={itemId}
                  key={question.questionIdentity}
                  question={question}
                  range={data.range}
                  setTitle={data.set.title}
                />
              ))}
            </ol>
          ) : null}
        </div>
      </TeacherCard>
    </div>
  );
}

function OverviewGrid({
  overview,
  setTitle
}: {
  overview: BasSetDetailResponse["overview"];
  setTitle: string;
}) {
  return (
    <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-5">
      <div className="xl:col-span-1">
        <p className="text-[11px] font-semibold text-student-muted">首次练习平均正确率</p>
        <div className="mt-2">
          <AccuracyDisplay
            accuracy={overview.firstAccuracy}
            sampleLabel={`${formatCount(overview.firstValidStudents)} 人首次有效成绩`}
            tone="compact"
          />
        </div>
      </div>
      <Metric
        label="首次练习平均耗时"
        value={formatDurationSeconds(overview.firstAverageElapsedSeconds)}
        note={
          overview.firstTimedStudents > 0
            ? `${formatCount(overview.firstTimedStudents)} 人有有效耗时`
            : "暂无有效耗时"
        }
      />
      <Metric
        label="独立参与学生"
        value={formatCount(overview.participantCount)}
        note="所选范围内完成正式练习"
      />
      <Metric
        label="总练习次数"
        value={formatCount(overview.practiceCount)}
        note="正式套题提交次数"
      />
      <Metric
        label="首次有效成绩学生"
        value={formatCount(overview.firstValidStudents)}
        note={`首次样本 ${formatCount(overview.firstSampleStudents)} 人`}
      />
      <p className="sr-only">当前套题：{setTitle}</p>
    </div>
  );
}

function Metric({
  label,
  note,
  value
}: {
  label: string;
  note: string;
  value: string;
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold text-student-muted">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-student-text">{value}</p>
      <p className="mt-0.5 text-[11px] text-student-muted">{note}</p>
    </div>
  );
}

function SetQuestionRow({
  homeReturn,
  itemId,
  question,
  range,
  setTitle
}: {
  homeReturn: { search: string; pages: number } | null;
  itemId: string;
  question: BasSetQuestionItem;
  range: StatisticsRange;
  setTitle: string;
}) {
  return (
    <li>
      <Link
        aria-label={`查看${setTitle}第 ${question.questionOrder} 题的单题详情`}
        className="grid gap-3 rounded-xl border border-student-border bg-white p-3.5 transition hover:border-student-primary-border hover:shadow-[0_5px_18px_rgba(60,47,119,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30 xl:grid-cols-[56px_minmax(0,1fr)_210px_24px] xl:items-center"
        href={basQuestionStatisticsHref(itemId, question.questionIdentity, {
          context: "set",
          range,
          home: homeReturn ?? undefined
        })}
      >
        <div className="flex items-center justify-between gap-3 xl:block">
          <span className="inline-flex h-10 min-w-10 items-center justify-center rounded-xl bg-student-primary-soft px-2 text-sm font-bold tabular-nums text-student-primary">
            Q{question.questionOrder}
          </span>
          <SampleBadge state={question.sampleState} />
        </div>

        <div className="min-w-0">
          <p className="text-sm font-semibold leading-6 text-student-text">
            {question.prompt || "题目原文暂不可用"}
          </p>
          <p className="mt-1.5 text-xs leading-5 text-student-muted">
            <span className="font-semibold text-student-text">正确句子：</span>
            {question.correctSentence || "—"}
          </p>
          <p className="mt-1 text-[11px] text-student-muted">
            有效作答学生 {formatCount(question.studentCount)} 人 · 正确 {formatCount(question.correctAnswers)} · 错误 {formatCount(question.wrongAnswers)}
            {question.unansweredAnswers > 0 ? ` · 未作答 ${formatCount(question.unansweredAnswers)}` : ""}
            {question.ungradedAnswers > 0 ? ` · 未评分 ${formatCount(question.ungradedAnswers)}` : ""}
            {question.missingAnswers > 0 ? ` · 缺失作答 ${formatCount(question.missingAnswers)}` : ""}
          </p>
        </div>

        <div>
          {question.accuracy === null ? (
            <div className="text-sm font-semibold text-student-muted">
              {question.sampleState === "no-records"
                ? "暂无首次练习记录"
                : question.sampleState === "missing-answers"
                  ? "首次练习缺少作答记录"
                  : "暂无有效作答"}
            </div>
          ) : (
            <AccuracyDisplay
              accuracy={question.accuracy}
              sampleLabel={`${formatCount(question.validAnswers)} 次有效作答`}
              tone="compact"
            />
          )}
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

function SampleBadge({ state }: { state: BasSetQuestionSampleState }) {
  if (state === "scored") return null;
  const text =
    state === "no-records"
      ? "暂无练习"
      : state === "missing-answers"
        ? "缺失作答"
        : "无有效作答";
  return (
    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
      {text}
    </span>
  );
}

function SetHeaderSkeleton() {
  return (
    <div className="grid gap-2" role="status" aria-label="正在加载套题信息">
      <TeacherSkeleton className="h-4 w-24" />
      <TeacherSkeleton className="h-7 w-2/3" />
      <TeacherSkeleton className="h-4 w-1/2" />
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div
      aria-label="正在加载套题总览"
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
