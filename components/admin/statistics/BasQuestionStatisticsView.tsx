"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Loader2,
  Users
} from "lucide-react";
import { ModalShell } from "@/components/shared/ConfirmDialog";
import { QuestionDisplay } from "@/components/shared/QuestionDisplay";
import {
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
  formatRatioPercent
} from "@/lib/adminStatistics/format.ts";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range.ts";
import {
  basGrammarCategoryHref,
  basQuestionStatisticsHref,
  basSetStatisticsHref,
  unifiedStudentStatisticsHref
} from "@/lib/adminStatistics/routes.ts";
import type {
  BasErrorAnswerGroup,
  BasErrorAnswerSelection,
  BasErrorAnswerStudent,
  BasErrorAnswersResponse,
  BasErrorAnswerStudentsResponse,
  BasQuestionDetailResponse,
  BasQuestionStatisticsContext,
  StatisticsRange,
  StatisticsRangeKind
} from "@/lib/adminStatistics/types.ts";
import {
  AccuracyDisplay,
  CompactSkeletonRows,
  EmptyPanel,
  PanelError,
  RankBadge,
  StatisticsSkeletonRows
} from "./BasStatisticsUI";
import { StatisticsRangePicker } from "./StatisticsRangePicker";

const ALL_TIME: StatisticsRange = {
  kind: "all",
  from: null,
  to: null,
  label: "全部时间"
};

export function BasQuestionStatisticsView({
  category,
  context,
  homeReturn,
  initialRange,
  itemId,
  questionIdentity
}: {
  category: string | null;
  context: BasQuestionStatisticsContext;
  homeReturn: { search: string; pages: number } | null;
  initialRange: {
    kind: StatisticsRangeKind;
    from: string | null;
    to: string | null;
  };
  itemId: string;
  questionIdentity: string;
}) {
  const [rangeKind, setRangeKind] = useState<StatisticsRangeKind>(
    initialRange.kind
  );
  const [customFrom, setCustomFrom] = useState(initialRange.from ?? "");
  const [customTo, setCustomTo] = useState(initialRange.to ?? "");
  const [data, setData] = useState<BasQuestionDetailResponse | null>(null);
  const [resolvedRange, setResolvedRange] = useState<StatisticsRange>(ALL_TIME);
  const [loading, setLoading] = useState(true);
  const [detailError, setDetailError] = useState("");
  const [detailReload, setDetailReload] = useState(0);

  const [selection, setSelection] = useState<BasErrorAnswerSelection>("all");
  const [groups, setGroups] = useState<BasErrorAnswerGroup[]>([]);
  const [errorPage, setErrorPage] = useState(1);
  const [errorTotal, setErrorTotal] = useState(0);
  const [errorHasMore, setErrorHasMore] = useState(false);
  const [participantCount, setParticipantCount] = useState(0);
  const [errorsLoading, setErrorsLoading] = useState(true);
  const [errorsLoadingMore, setErrorsLoadingMore] = useState(false);
  const [errorsError, setErrorsError] = useState("");
  const [errorsLoadMoreError, setErrorsLoadMoreError] = useState("");
  const [errorsReload, setErrorsReload] = useState(0);
  const [selectedGroup, setSelectedGroup] = useState<BasErrorAnswerGroup | null>(
    null
  );

  const detailRequestId = useRef(0);
  const errorsRequestId = useRef(0);
  const errorsLoadMoreController = useRef<AbortController | null>(null);

  const resolution = useMemo(
    () => resolveStatisticsRange({ kind: rangeKind, from: customFrom, to: customTo }),
    [customFrom, customTo, rangeKind]
  );
  const requestedRange = resolution.range;
  const activeRange = requestedRange ?? resolvedRange;
  const rangeKey = rangeDependencyKey(activeRange);

  useEffect(() => {
    const id = ++detailRequestId.current;
    if (!requestedRange || resolution.error) {
      setLoading(false);
      return;
    }
    if (context === "grammar" && !category) {
      setLoading(false);
      setDetailError("缺少语法分类，无法确定单题统计口径。");
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setDetailError("");
    setData(null);
    const params = new URLSearchParams(rangeQueryString(requestedRange));
    params.set("context", context);
    if (context === "grammar" && category) params.set("category", category);

    fetchAdminStatistics<BasQuestionDetailResponse>(
      `/api/admin/statistics/bas/sets/${encodeURIComponent(itemId)}/questions/${encodeURIComponent(questionIdentity)}?${params.toString()}`,
      controller.signal
    )
      .then((payload) => {
        if (detailRequestId.current !== id) return;
        setData(payload);
        setResolvedRange(payload.range);
      })
      .catch((loadError) => {
        if (detailRequestId.current !== id || isAbortError(loadError)) return;
        setDetailError(
          statisticsErrorText(loadError, "单题统计加载失败，请稍后重试。")
        );
      })
      .finally(() => {
        if (detailRequestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [
    category,
    context,
    itemId,
    questionIdentity,
    requestedRange,
    resolution.error,
    detailReload
  ]);

  useEffect(() => {
    const id = ++errorsRequestId.current;
    errorsLoadMoreController.current?.abort();
    errorsLoadMoreController.current = null;
    setSelectedGroup(null);
    if (!requestedRange || resolution.error) {
      setErrorsLoading(false);
      return;
    }
    const controller = new AbortController();
    setErrorsLoading(true);
    setErrorsLoadingMore(false);
    setErrorsError("");
    setErrorsLoadMoreError("");
    setGroups([]);
    setErrorPage(1);
    setErrorTotal(0);
    setErrorHasMore(false);
    setParticipantCount(0);

    fetchAdminStatistics<BasErrorAnswersResponse>(
      buildErrorAnswersPath({
        itemId,
        questionIdentity,
        range: requestedRange,
        selection,
        page: 1
      }),
      controller.signal
    )
      .then((payload) => {
        if (errorsRequestId.current !== id) return;
        setGroups(payload.groups);
        setErrorPage(payload.page);
        setErrorTotal(payload.total);
        setErrorHasMore(payload.hasMore);
        setParticipantCount(payload.participantCount);
        setResolvedRange(payload.range);
      })
      .catch((loadError) => {
        if (errorsRequestId.current !== id || isAbortError(loadError)) return;
        setErrorsError(
          statisticsErrorText(loadError, "错误答案统计加载失败，请稍后重试。")
        );
      })
      .finally(() => {
        if (errorsRequestId.current === id) setErrorsLoading(false);
      });

    return () => controller.abort();
  }, [
    itemId,
    questionIdentity,
    rangeKey,
    requestedRange,
    resolution.error,
    selection,
    errorsReload
  ]);

  useEffect(() => {
    if (typeof window === "undefined" || !requestedRange) return;
    const href = basQuestionStatisticsHref(itemId, questionIdentity, {
      context,
      category,
      range: requestedRange,
      home: homeReturn ?? undefined
    });
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== href) window.history.replaceState(null, "", href);
  }, [category, context, homeReturn, itemId, questionIdentity, requestedRange]);

  const backHref =
    context === "grammar" && category
      ? basGrammarCategoryHref(category, activeRange)
      : basSetStatisticsHref(itemId, {
          range: activeRange,
          home: homeReturn ?? undefined
        });
  const backLabel =
    context === "grammar" ? "返回语法分类排行" : "返回套题详情";

  async function loadMoreErrors() {
    if (errorsLoading || errorsLoadingMore || !errorHasMore) return;
    const id = ++errorsRequestId.current;
    errorsLoadMoreController.current?.abort();
    const controller = new AbortController();
    errorsLoadMoreController.current = controller;
    setErrorsLoadingMore(true);
    setErrorsLoadMoreError("");

    try {
      const payload = await fetchAdminStatistics<BasErrorAnswersResponse>(
        buildErrorAnswersPath({
          itemId,
          questionIdentity,
          range: activeRange,
          selection,
          page: errorPage + 1
        }),
        controller.signal
      );
      if (errorsRequestId.current !== id) return;
      setGroups((current) => {
        const seen = new Set(current.map((group) => group.answerGroupKey));
        return [
          ...current,
          ...payload.groups.filter((group) => !seen.has(group.answerGroupKey))
        ];
      });
      setErrorPage(payload.page);
      setErrorTotal(payload.total);
      setErrorHasMore(payload.hasMore);
      setParticipantCount(payload.participantCount);
      setResolvedRange(payload.range);
    } catch (loadError) {
      if (errorsRequestId.current !== id || isAbortError(loadError)) return;
      setErrorsLoadMoreError(
        statisticsErrorText(loadError, "加载更多失败，请稍后重试。")
      );
    } finally {
      if (errorsRequestId.current === id) setErrorsLoadingMore(false);
    }
  }

  const question = data?.question;
  const stats = data?.stats;

  return (
    <div className="grid gap-6">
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
      </TeacherCard>

      {detailError ? (
        <PanelError
          text={detailError}
          onRetry={() => setDetailReload((value) => value + 1)}
        />
      ) : null}

      <TeacherCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-student-border px-4 py-5 sm:px-6">
          <div>
            <p className="text-sm font-semibold text-student-primary">题目信息</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-student-text">
              {question
                ? `${question.title} · 第 ${question.questionOrder} 题`
                : "正在加载题目"}
            </h2>
            {question ? (
              <p className="mt-2 text-sm text-student-muted">
                编号 {question.displayNumber ?? "—"}
                {question.sourceSetId ? ` · 来源套题 ${question.sourceSetId}` : ""}
              </p>
            ) : null}
          </div>
          <ContextBadge category={data?.category ?? category} context={context} />
        </div>

        <div className="grid gap-5 p-4 sm:p-5">
          {loading && !data ? (
            <QuestionInfoSkeleton />
          ) : question ? (
            <>
              <QuestionDisplay
                answers={[]}
                hideQuestionNumber
                locale="zh-CN"
                options={question.options.map((text, index) => ({
                  id: `${question.questionIdentity}-${index}`,
                  text
                }))}
                prompt={question.prompt}
                questionNumber={question.questionOrder}
                readOnly
                template={question.sentenceTemplate}
              />

              <div className="rounded-xl border border-student-primary-border bg-student-primary-soft/55 p-4">
                <p className="text-xs font-semibold text-student-primary">正确的完整句子</p>
                <p className="mt-2 text-lg font-semibold leading-7 text-student-text">
                  {question.correctSentence || "—"}
                </p>
              </div>

              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-student-muted">现有语法标签</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {question.grammarTags.length > 0 ? (
                      question.grammarTags.map((tag) => (
                        <span
                          className="rounded-full border border-student-border bg-student-bg px-2.5 py-1 text-xs font-semibold text-student-text"
                          key={tag}
                        >
                          {tag}
                        </span>
                      ))
                    ) : (
                      <span className="text-sm text-student-muted">未标注</span>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold text-student-muted">干扰词</p>
                  <p className="mt-1.5 text-sm leading-6 text-student-text">
                    {question.distractors.length > 0
                      ? question.distractors.join(" · ")
                      : "无单独干扰词"}
                  </p>
                </div>
              </div>
            </>
          ) : !detailError ? (
            <EmptyPanel text="未找到该题目。" />
          ) : null}
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-student-border px-4 py-4 sm:px-5">
          <div>
            <TeacherSectionTitle>单题统计</TeacherSectionTitle>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-student-muted">
              {context === "grammar"
                ? "沿用来源语法分类排行的单题口径：正式练习与符合条件的语法专项，仅统计有效评分作答，排除错题订正。"
                : "基于该套题每名学生历史首次正式练习中的对应题目作答；语法专项与错题订正不纳入。"}
            </p>
          </div>
          {stats?.rank !== null && stats?.rank !== undefined ? (
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-student-muted">
              分类排名
              <RankBadge label="分类排名" rank={stats.rank} />
            </span>
          ) : null}
        </div>

        <div className="p-4 sm:p-5">
          {loading && !data ? (
            <StatisticsSkeletonRows rows={2} />
          ) : stats ? (
            <div className="grid gap-5">
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                <div>
                  <p className="text-[11px] font-semibold text-student-muted">
                    {context === "grammar" ? "分类单题正确率" : "首次练习正确率"}
                  </p>
                  <div className="mt-2">
                    <AccuracyDisplay
                      accuracy={stats.accuracy}
                      sampleLabel={`${formatCount(stats.validAnswers)} 次有效作答`}
                      tone="compact"
                    />
                  </div>
                </div>
                <Metric
                  label="有效作答学生"
                  value={`${formatCount(stats.studentCount)} 人`}
                  note={`有效作答 ${formatCount(stats.validAnswers)} 次`}
                />
                <Metric
                  label="正确 / 错误"
                  value={`${formatCount(stats.correctAnswers)} / ${formatCount(stats.wrongAnswers)}`}
                  note="仅有效评分作答"
                />
                <Metric
                  label="作答记录"
                  value={`${formatCount(stats.answerRows)} 条`}
                  note={
                    stats.sampleState === "scored"
                      ? "已形成有效正确率"
                      : stats.sampleState === "missing-answers"
                        ? "首次练习缺少对应作答"
                        : stats.sampleState === "no-valid-answers"
                          ? "暂无有效评分作答"
                          : "暂无作答记录"
                  }
                />
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-xl border border-student-border bg-student-bg px-3.5 py-3 text-xs text-student-muted">
                <span>未作答 {formatCount(stats.unansweredAnswers)}</span>
                <span>未评分 {formatCount(stats.ungradedAnswers)}</span>
                {context === "set" ? (
                  <span>缺失作答 {formatCount(stats.missingAnswers)}</span>
                ) : (
                  <span>语法分类口径不将未评分或未作答计入有效样本</span>
                )}
                {context === "grammar" && stats.minStudents !== null ? (
                  <span>
                    有效学生 ≥ {formatCount(stats.minStudents)} 人才进入分类排名
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-student-border px-4 py-4 sm:px-5">
          <div>
            <TeacherSectionTitle>常见错误答案</TeacherSectionTitle>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-student-muted">
              按标准化后的完整词序归并；大小写与存储格式差异合并，不做语义相似度合并。该切换只影响下方错误答案与学生名单，不改变上方能力统计口径。
            </p>
          </div>
          <div
            aria-label="错误答案统计范围"
            className="flex gap-1.5"
            role="group"
          >
            <ScopeButton
              active={selection === "all"}
              label="全部练习"
              onClick={() => setSelection("all")}
            />
            <ScopeButton
              active={selection === "first"}
              label="首次练习"
              onClick={() => setSelection("first")}
            />
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {errorsError ? (
            <PanelError
              text={errorsError}
              onRetry={() => setErrorsReload((value) => value + 1)}
            />
          ) : errorsLoading ? (
            <CompactSkeletonRows rows={4} />
          ) : groups.length === 0 ? (
            <EmptyPanel
              text={
                selection === "first"
                  ? "当前范围内没有可归并的首次练习错误答案。未作答、未评分、无法解析或首次成绩缺失的作答不计为已确认错误答案。"
                  : "当前范围内没有可归并的错误答案。未作答、未评分或无法解析的作答不计为已确认错误答案。"
              }
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-student-border bg-student-bg px-3.5 py-2.5 text-xs leading-5 text-student-muted">
                <span>
                  占比 = 该组独立学生数 ÷ 本题有效作答学生数（当前 {formatCount(participantCount)} 人）。
                </span>
                <span>
                  同一学生可出现在多组错误答案中，因此各组占比合计可超过 100%。
                </span>
              </div>

              <ol className="mt-3 grid list-none gap-2.5">
                {groups.map((group) => (
                  <ErrorGroupRow
                    group={group}
                    key={group.answerGroupKey}
                    onOpen={() => setSelectedGroup(group)}
                    participantCount={participantCount}
                  />
                ))}
              </ol>

              {errorsLoadMoreError ? (
                <div className="mt-4">
                  <PanelError
                    text={errorsLoadMoreError}
                    onRetry={() => void loadMoreErrors()}
                  />
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-student-muted">
                  {errorHasMore
                    ? `已显示 ${formatCount(groups.length)} / ${formatCount(errorTotal)} 组`
                    : groups.length > 0
                      ? `已显示全部 ${formatCount(errorTotal)} 组错误答案`
                      : ""}
                </p>
                {errorHasMore ? (
                  <button
                    className="teacher-button-secondary"
                    disabled={errorsLoadingMore || errorsLoading}
                    onClick={() => void loadMoreErrors()}
                    type="button"
                  >
                    {errorsLoadingMore ? (
                      <Loader2 aria-hidden="true" className="animate-spin" size={16} />
                    ) : null}
                    {errorsLoadingMore ? "正在加载" : "加载更多（10 组）"}
                  </button>
                ) : null}
              </div>
            </>
          )}
        </div>
      </TeacherCard>

      {selectedGroup ? (
        <ErrorAnswerStudentsDialog
          answerGroup={selectedGroup}
          backHref={basQuestionStatisticsHref(itemId, questionIdentity, {
            context,
            range: activeRange,
            category,
            home: homeReturn ?? undefined
          })}
          itemId={itemId}
          onClose={() => setSelectedGroup(null)}
          questionIdentity={questionIdentity}
          range={activeRange}
          selection={selection}
        />
      ) : null}
    </div>
  );
}

function ContextBadge({
  category,
  context
}: {
  category: string | null;
  context: BasQuestionStatisticsContext;
}) {
  return (
    <span
      className={
        context === "grammar"
          ? "inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700"
          : "inline-flex rounded-full border border-student-primary-border bg-student-primary-soft px-3 py-1.5 text-xs font-semibold text-student-primary"
      }
    >
      {context === "grammar"
        ? `语法分类口径${category ? ` · ${category}` : ""}`
        : "正式套题首次练习口径"}
    </span>
  );
}

function ScopeButton({
  active,
  label,
  onClick
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={active}
      className={
        active
          ? "inline-flex min-h-9 items-center justify-center rounded-[10px] border border-student-primary bg-student-primary px-3 py-1.5 text-xs font-semibold text-white"
          : "teacher-button-secondary min-h-9 px-3 py-1.5 text-xs"
      }
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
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

function ErrorGroupRow({
  group,
  onOpen,
  participantCount
}: {
  group: BasErrorAnswerGroup;
  onOpen: () => void;
  participantCount: number;
}) {
  return (
    <li>
      <button
        className="grid w-full grid-cols-2 gap-3 rounded-xl border border-student-error-border bg-student-error-soft/35 p-3.5 text-left transition hover:border-student-error hover:shadow-[0_5px_18px_rgba(190,60,80,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-error/30 sm:grid-cols-[minmax(0,1fr)_100px_100px_110px_92px] sm:items-center"
        onClick={onOpen}
        type="button"
      >
        <p className="col-span-2 break-words text-sm font-semibold leading-6 text-student-text sm:col-span-1">
          {group.answerGroupKey}
        </p>
        <div>
          <p className="text-sm font-bold tabular-nums text-student-text">
            {formatCount(group.answerCount)}
          </p>
          <p className="text-[11px] text-student-muted">累计出现</p>
        </div>
        <div>
          <p className="text-sm font-bold tabular-nums text-student-text">
            {formatCount(group.studentCount)}
          </p>
          <p className="text-[11px] text-student-muted">独立学生</p>
        </div>
        <div>
          <p className="text-sm font-bold tabular-nums text-student-error">
            {formatRatioPercent(group.studentCount, participantCount)}
          </p>
          <p className="text-[11px] text-student-muted">占该题有效作答学生</p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-student-primary sm:justify-self-end">
          <Users aria-hidden="true" size={14} />
          查看学生
        </span>
      </button>
    </li>
  );
}

function ErrorAnswerStudentsDialog({
  answerGroup,
  backHref,
  itemId,
  onClose,
  questionIdentity,
  range,
  selection
}: {
  answerGroup: BasErrorAnswerGroup;
  backHref: string;
  itemId: string;
  onClose: () => void;
  questionIdentity: string;
  range: StatisticsRange;
  selection: BasErrorAnswerSelection;
}) {
  const [students, setStudents] = useState<BasErrorAnswerStudent[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(answerGroup.studentCount);
  const [hasMore, setHasMore] = useState(
    answerGroup.studentCount > 0
  );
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
    setStudents([]);
    setPage(1);

    fetchAdminStatistics<BasErrorAnswerStudentsResponse>(
      buildErrorStudentsPath({
        itemId,
        questionIdentity,
        range,
        selection,
        answerGroupKey: answerGroup.answerGroupKey,
        page: 1
      }),
      controller.signal
    )
      .then((payload) => {
        if (requestId.current !== id) return;
        setStudents(payload.students);
        setPage(payload.page);
        setTotal(payload.total);
        setHasMore(payload.hasMore);
      })
      .catch((loadError) => {
        if (requestId.current !== id || isAbortError(loadError)) return;
        setError(
          statisticsErrorText(loadError, "学生名单加载失败，请稍后重试。")
        );
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [
    answerGroup.answerGroupKey,
    itemId,
    questionIdentity,
    range,
    reloadToken,
    selection
  ]);

  async function loadMore() {
    if (loading || loadingMore || !hasMore) return;
    const id = ++requestId.current;
    loadMoreController.current?.abort();
    const controller = new AbortController();
    loadMoreController.current = controller;
    setLoadingMore(true);
    setLoadMoreError("");

    try {
      const payload = await fetchAdminStatistics<BasErrorAnswerStudentsResponse>(
        buildErrorStudentsPath({
          itemId,
          questionIdentity,
          range,
          selection,
          answerGroupKey: answerGroup.answerGroupKey,
          page: page + 1
        }),
        controller.signal
      );
      if (requestId.current !== id) return;
      setStudents((current) => {
        const seen = new Set(current.map((student) => student.studentId));
        return [
          ...current,
          ...payload.students.filter((student) => !seen.has(student.studentId))
        ];
      });
      setPage(payload.page);
      setTotal(payload.total);
      setHasMore(payload.hasMore);
    } catch (loadError) {
      if (requestId.current !== id || isAbortError(loadError)) return;
      setLoadMoreError(
        statisticsErrorText(loadError, "加载更多失败，请稍后重试。")
      );
    } finally {
      if (requestId.current === id) setLoadingMore(false);
    }
  }

  return (
    <ModalShell label="错误答案学生名单" onClose={onClose} open size="wide">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-student-primary">错误答案学生名单</p>
          <h2 className="mt-1 text-lg font-bold leading-7 text-student-text">
            {answerGroup.answerGroupKey}
          </h2>
          <p className="mt-1 text-xs text-student-muted">
            独立学生 {formatCount(answerGroup.studentCount)} 人 · 累计出现 {formatCount(answerGroup.answerCount)} 次
            {answerGroup.studentCount > 0
              ? ` · 占本题有效作答学生 ${formatRatioPercent(answerGroup.studentCount, answerGroup.participantCount)}`
              : ""}
          </p>
        </div>
        <button
          className="teacher-button-secondary min-h-8 shrink-0 px-2.5 py-1 text-xs"
          onClick={onClose}
          type="button"
        >
          关闭
        </button>
      </div>

      <div className="mt-4">
        {error ? (
          <PanelError text={error} onRetry={() => setReloadToken((value) => value + 1)} />
        ) : loading ? (
          <CompactSkeletonRows rows={4} />
        ) : students.length === 0 ? (
          <EmptyPanel text="当前范围内没有提交该错误答案的学生。" />
        ) : (
          <>
            <ol className="grid list-none gap-2">
              {students.map((student) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-student-border bg-white px-3.5 py-2.5"
                  key={student.studentId}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-student-text">
                      {student.displayName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-student-muted">
                      {student.account ?? "无账号信息"} · 提交 {formatCount(student.submitCount)} 次
                    </p>
                  </div>
                  <Link
                    className="inline-flex min-h-8 items-center text-xs font-semibold text-student-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
                    href={unifiedStudentStatisticsHref(student.studentId, {
                      range,
                      source: "bas-question",
                      back: backHref
                    })}
                  >
                    查看学生统计
                  </Link>
                </li>
              ))}
            </ol>

            {loadMoreError ? (
              <div className="mt-3">
                <PanelError text={loadMoreError} onRetry={() => void loadMore()} />
              </div>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-student-muted">
                已显示 {formatCount(students.length)} / {formatCount(total)} 人
              </p>
              {hasMore ? (
                <button
                  className="teacher-button-secondary"
                  disabled={loadingMore}
                  onClick={() => void loadMore()}
                  type="button"
                >
                  {loadingMore ? (
                    <Loader2 aria-hidden="true" className="animate-spin" size={15} />
                  ) : null}
                  {loadingMore ? "正在加载" : "加载更多（20 名）"}
                </button>
              ) : null}
            </div>
          </>
        )}
      </div>
    </ModalShell>
  );
}

function buildErrorAnswersPath(input: {
  itemId: string;
  questionIdentity: string;
  range: StatisticsRange;
  selection: BasErrorAnswerSelection;
  page: number;
}) {
  const params = new URLSearchParams(rangeQueryString(input.range));
  params.set("selection", input.selection);
  params.set("page", String(input.page));
  return `/api/admin/statistics/bas/sets/${encodeURIComponent(input.itemId)}/questions/${encodeURIComponent(input.questionIdentity)}/errors?${params.toString()}`;
}

function buildErrorStudentsPath(input: {
  itemId: string;
  questionIdentity: string;
  range: StatisticsRange;
  selection: BasErrorAnswerSelection;
  answerGroupKey: string;
  page: number;
}) {
  const params = new URLSearchParams(rangeQueryString(input.range));
  params.set("selection", input.selection);
  params.set("key", input.answerGroupKey);
  params.set("page", String(input.page));
  return `/api/admin/statistics/bas/sets/${encodeURIComponent(input.itemId)}/questions/${encodeURIComponent(input.questionIdentity)}/errors/students?${params.toString()}`;
}

function QuestionInfoSkeleton() {
  return (
    <div className="grid gap-3" role="status" aria-label="正在加载题目信息">
      <TeacherSkeleton className="h-5 w-2/3" />
      <TeacherSkeleton className="h-20 w-full rounded-xl" />
      <TeacherSkeleton className="h-16 w-full rounded-xl" />
    </div>
  );
}
