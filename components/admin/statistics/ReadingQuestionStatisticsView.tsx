"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  ExternalLink,
  Loader2,
  Users
} from "lucide-react";
import { ModalShell } from "@/components/shared/ConfirmDialog";
import {
  TeacherCard,
  TeacherSectionTitle,
  TeacherSkeleton
} from "@/components/teacher/TeacherUI";
import {
  fetchAdminStatistics,
  isAbortError,
  rangeDependencyKey,
  statisticsErrorText
} from "@/lib/adminStatistics/client.ts";
import {
  formatCount,
  formatRatioPercent
} from "@/lib/adminStatistics/format.ts";
import { resolveStatisticsRange } from "@/lib/adminStatistics/range.ts";
import { formatReadingErrorAnswerLabel } from "@/lib/adminStatistics/readingDetail.ts";
import {
  readingCategoryHref,
  readingMaterialDetailHref,
  readingQuestionDetailApiPath,
  readingQuestionDetailHref,
  readingQuestionErrorApiPath,
  readingQuestionErrorStudentsApiPath
} from "@/lib/adminStatistics/readingRoutes.ts";
import type {
  ReadingCategoryDimension,
  ReadingDetailContext,
  ReadingErrorAnswerGroup,
  ReadingErrorAnswerSelection,
  ReadingErrorAnswerStudent,
  ReadingErrorAnswersResponse,
  ReadingErrorAnswerStudentsResponse,
  ReadingMaterialTab,
  ReadingOptionView,
  ReadingQuestionContentView,
  ReadingQuestionDetailResponse
} from "@/lib/adminStatistics/readingTypes.ts";
import { unifiedStudentStatisticsHref } from "@/lib/adminStatistics/routes.ts";
import type {
  StatisticsRange,
  StatisticsRangeKind
} from "@/lib/adminStatistics/types.ts";
import {
  AccuracyDisplay,
  CompactSkeletonRows,
  EmptyPanel,
  PanelError,
  StatisticsSkeletonRows
} from "./BasStatisticsUI";
import {
  ReadingDetailContextBadge,
  ReadingDetailNote,
  ReadingMetric,
  ReadingScopeToggle,
  ReadingTypeBadge
} from "./ReadingDetailUI";
import { StatisticsRangePicker } from "./StatisticsRangePicker";

const ALL_TIME: StatisticsRange = {
  kind: "all",
  from: null,
  to: null,
  label: "全部时间"
};

export function ReadingQuestionStatisticsView({
  category,
  categoryPages,
  context,
  dimension,
  homePages,
  homeSearch,
  initialRange,
  itemId,
  pointIdentity,
  source,
  tab
}: {
  category: string | null;
  categoryPages: number;
  context: ReadingDetailContext;
  dimension: ReadingCategoryDimension | null;
  homePages: number;
  homeSearch: string;
  initialRange: {
    kind: StatisticsRangeKind;
    from: string | null;
    to: string | null;
  };
  itemId: string;
  pointIdentity: string;
  source: "ranking" | "category";
  tab: ReadingMaterialTab;
}) {
  const [rangeKind, setRangeKind] = useState<StatisticsRangeKind>(initialRange.kind);
  const [customFrom, setCustomFrom] = useState(initialRange.from ?? "");
  const [customTo, setCustomTo] = useState(initialRange.to ?? "");
  const [data, setData] = useState<ReadingQuestionDetailResponse | null>(null);
  const [resolvedRange, setResolvedRange] = useState<StatisticsRange>(ALL_TIME);
  const [loading, setLoading] = useState(true);
  const [detailError, setDetailError] = useState("");
  const [detailReload, setDetailReload] = useState(0);

  const [selection, setSelection] = useState<ReadingErrorAnswerSelection>("all");
  const [groups, setGroups] = useState<ReadingErrorAnswerGroup[]>([]);
  const [errorPage, setErrorPage] = useState(1);
  const [errorTotal, setErrorTotal] = useState(0);
  const [errorHasMore, setErrorHasMore] = useState(false);
  const [participantCount, setParticipantCount] = useState(0);
  const [errorsLoading, setErrorsLoading] = useState(true);
  const [errorsLoadingMore, setErrorsLoadingMore] = useState(false);
  const [errorsError, setErrorsError] = useState("");
  const [errorsLoadMoreError, setErrorsLoadMoreError] = useState("");
  const [errorsReload, setErrorsReload] = useState(0);
  const [selectedGroup, setSelectedGroup] = useState<ReadingErrorAnswerGroup | null>(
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
  const home = useMemo(
    () => ({ search: homeSearch, pages: homePages }),
    [homePages, homeSearch]
  );

  useEffect(() => {
    const id = ++detailRequestId.current;
    if (!requestedRange || resolution.error) {
      setLoading(false);
      return;
    }
    if (context === "rap-category" && (!category || tab !== "rap")) {
      setLoading(false);
      setDetailError("缺少 RAP 题型分类，无法确定单题统计口径。");
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setDetailError("");
    setData(null);

    fetchAdminStatistics<ReadingQuestionDetailResponse>(
      readingQuestionDetailApiPath({
        itemId,
        pointIdentity,
        tab,
        context,
        category,
        range: requestedRange
      }),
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
    pointIdentity,
    requestedRange,
    resolution.error,
    tab,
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
    if (context === "rap-category" && (!category || tab !== "rap")) {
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

    fetchAdminStatistics<ReadingErrorAnswersResponse>(
      readingQuestionErrorApiPath({
        itemId,
        pointIdentity,
        tab,
        context,
        category,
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
    category,
    context,
    itemId,
    pointIdentity,
    rangeKey,
    requestedRange,
    resolution.error,
    selection,
    tab,
    errorsReload
  ]);

  useEffect(() => {
    if (typeof window === "undefined" || !requestedRange) return;
    const href = readingQuestionDetailHref(itemId, pointIdentity, {
      tab,
      source,
      range: requestedRange,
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
    pointIdentity,
    requestedRange,
    source,
    tab
  ]);

  async function loadMoreErrors() {
    if (errorsLoading || errorsLoadingMore || !errorHasMore) return;
    const id = ++errorsRequestId.current;
    errorsLoadMoreController.current?.abort();
    const controller = new AbortController();
    errorsLoadMoreController.current = controller;
    setErrorsLoadingMore(true);
    setErrorsLoadMoreError("");

    try {
      const payload = await fetchAdminStatistics<ReadingErrorAnswersResponse>(
        readingQuestionErrorApiPath({
          itemId,
          pointIdentity,
          tab,
          context,
          category,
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
  const categoryContext = context === "rap-category" && category;
  const backHref = categoryContext && category
    ? readingCategoryHref({
        tab: "rap",
        dimension: "question_category",
        category,
        range: activeRange,
        home,
        categoryPages
      })
    : readingMaterialDetailHref(itemId, {
        tab,
        range: activeRange,
        source,
        home,
        category,
        dimension,
        categoryPages
      });
  const backLabel = categoryContext
    ? "返回题型分类排行"
    : "返回材料详情";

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
            <div className="flex flex-wrap items-center gap-2">
              <ReadingTypeBadge tab={tab} />
              <p className="text-sm font-semibold text-student-primary">题目信息</p>
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-student-text">
              {question
                ? `${data?.material.title ?? itemId} · ${question.label}`
                : detailError
                  ? "题目信息暂不可用"
                  : "正在加载题目"}
            </h2>
            {data ? (
              <p className="mt-2 text-sm text-student-muted">
                编号 {data.material.displayNumber} · {question?.prompt || "题目原文暂不可用"}
              </p>
            ) : null}
          </div>
          <ReadingDetailContextBadge
            category={data?.category ?? category}
            context={data?.context ?? context}
            rank={data?.stats.rank ?? null}
          />
        </div>

        <div className="grid gap-5 p-4 sm:p-5">
          {loading && !data ? (
            <QuestionInfoSkeleton />
          ) : question ? (
            <>
              <ReadingQuestionContentPanel question={question} />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <ReadingDetailNote>
                  答案展示沿用现有题目答案与解析口径；CTW 填空、RAP 选句题和句子插入题按真实答案身份展示，不假设所有答案都是 A/B/C/D 选项。
                </ReadingDetailNote>
                <Link
                  className="teacher-button-secondary min-h-9 px-3 py-1.5 text-xs"
                  href={`/teacher/question-bank/${encodeURIComponent(itemId)}?taskType=${tab}`}
                >
                  <ExternalLink aria-hidden="true" size={14} />
                  在题库中查看完整题目
                </Link>
              </div>
            </>
          ) : !detailError ? (
            <EmptyPanel text="未找到该题目。" />
          ) : (
            <EmptyPanel text="题目内容暂不可用；统计 RPC 部署后可重新加载。" />
          )}
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-student-border px-4 py-4 sm:px-5">
          <div>
            <TeacherSectionTitle>单题统计</TeacherSectionTitle>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-student-muted">
              {context === "rap-category"
                ? "沿用 RAP 题型分类排行口径：独立材料、Full Set 与 RAP 专项练习中的全部有效单题作答；错题订正不纳入。"
                : "基于该材料每名学生历史首次完整练习中的对应题目作答；RAP 专项练习与错题订正不纳入本口径。"}
            </p>
          </div>
          {stats?.rank !== null && stats?.rank !== undefined ? (
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-student-muted">
              分类排名
              <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-student-primary-soft px-2 text-sm font-bold text-student-primary">
                #{stats.rank}
              </span>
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
                    {context === "rap-category" ? "分类单题正确率" : "材料首次练习正确率"}
                  </p>
                  <div className="mt-2">
                    <AccuracyDisplay
                      accuracy={stats.accuracy}
                      sampleLabel={`${formatCount(stats.validAnswers)} 次有效作答`}
                      tone="compact"
                    />
                  </div>
                </div>
                <ReadingMetric
                  label="有效作答学生"
                  note={`有效作答 ${formatCount(stats.validAnswers)} 次`}
                  value={`${formatCount(stats.studentCount)} 人`}
                />
                <ReadingMetric
                  label="正确 / 错误"
                  note="仅有效评分作答"
                  value={`${formatCount(stats.correctAnswers)} / ${formatCount(stats.wrongAnswers)}`}
                />
                <ReadingMetric
                  label="作答记录"
                  note={
                    stats.sampleState === "scored"
                      ? "已形成有效正确率"
                      : stats.sampleState === "missing-answers"
                        ? "首次练习缺少对应作答"
                        : stats.sampleState === "no-valid-answers"
                          ? "暂无有效评分作答"
                          : "暂无作答记录"
                  }
                  value={`${formatCount(stats.answerRows)} 条`}
                />
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-xl border border-student-border bg-student-bg px-3.5 py-3 text-xs text-student-muted">
                <span>未作答 {formatCount(stats.unansweredAnswers)}</span>
                <span>未评分 {formatCount(stats.ungradedAnswers)}</span>
                <span>无法解析 {formatCount(stats.unparseableWrongAnswers)}</span>
                {context === "material" ? (
                  <span>缺失作答 {formatCount(stats.missingAnswers)}</span>
                ) : (
                  <span>RAP 题型分类口径不将未作答或未评分计入有效样本</span>
                )}
                {context === "rap-category" && stats.minStudents !== null ? (
                  <span>
                    有效学生 ≥ {formatCount(stats.minStudents)} 人才进入分类排名
                  </span>
                ) : null}
              </div>
            </div>
          ) : (
            <EmptyPanel text="单题统计暂不可用。" />
          )}
        </div>
      </TeacherCard>

      <TeacherCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-student-border px-4 py-4 sm:px-5">
          <div>
            <TeacherSectionTitle>常见错误答案</TeacherSectionTitle>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-student-muted">
              {tab === "ctw"
                ? "按标准化后的完整填词归并；大小写、全半角和空白差异合并，不做语义相似度合并。"
                : tab === "rdl" || question?.questionType === "rap_multiple_choice"
                  ? "按真实选项身份归并；正确答案在数据库端聚合前已排除。"
                  : "按真实插入位置或句子身份归并；正确答案在数据库端聚合前已排除。"}
              该切换只影响下方错误答案与学生名单，不改变上方单题统计口径。
            </p>
          </div>
          <ReadingScopeToggle onChange={setSelection} value={selection} />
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
                  <ReadingErrorGroupRow
                    group={group}
                    key={group.answerGroupKey}
                    label={formatReadingErrorAnswerLabel(group, question)}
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
        <ReadingErrorAnswerStudentsDialog
          answerGroup={selectedGroup}
          category={category}
          context={context}
          itemId={itemId}
          onClose={() => setSelectedGroup(null)}
          pointIdentity={pointIdentity}
          question={question}
          range={activeRange}
          selection={selection}
          tab={tab}
        />
      ) : null}
    </div>
  );
}

function ReadingQuestionContentPanel({
  question
}: {
  question: ReadingQuestionContentView;
}) {
  return (
    <div className="grid gap-4">
      {question.prompt ? (
        <div className="rounded-xl border border-student-border bg-student-bg p-4">
          <p className="text-xs font-semibold text-student-muted">题干</p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-student-text">
            {question.prompt}
          </p>
        </div>
      ) : null}

      {question.questionType === "ctw" ? (
        <div className="grid gap-3">
          {question.ctwParagraphs.length > 0 ? (
            <div className="grid gap-3 rounded-xl border border-student-border bg-white p-4 text-sm leading-7 text-student-text">
              {question.ctwParagraphs.map((paragraph) => (
                <p className="whitespace-pre-wrap" key={paragraph.paragraphId}>
                  {paragraph.rawText}
                </p>
              ))}
            </div>
          ) : null}
          <div className="rounded-xl border border-student-primary-border bg-student-primary-soft/55 p-4">
            <p className="text-xs font-semibold text-student-primary">
              目标填空 · 第 {question.pointOrder} 空
            </p>
            <p className="mt-2 text-lg font-semibold leading-7 text-student-text">
              {question.correctAnswerLabel || "—"}
            </p>
          </div>
          {question.ctwSlots.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {question.ctwSlots.map((slot) => (
                <span
                  className={
                    slot.isTarget
                      ? "rounded-full border border-student-primary bg-student-primary px-2.5 py-1 text-xs font-semibold text-white"
                      : "rounded-full border border-student-border bg-white px-2.5 py-1 text-xs font-semibold text-student-text"
                  }
                  key={slot.slotId}
                >
                  第 {slot.slotOrder} 空 · {slot.answer || "—"}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {question.questionType === "rdl" ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div className="grid gap-3">
            {question.material ? (
              <div className="rounded-xl border border-student-border bg-white p-3">
                <p className="text-sm font-semibold text-student-text">
                  {question.material.title}
                </p>
                <p className="mt-1 text-xs text-student-muted">
                  {question.material.materialType ?? "RDL"} · {question.material.instruction ?? "阅读材料"}
                </p>
                {question.material.imageUrl ? (
                  <a
                    href={question.material.imageUrl}
                    rel="noreferrer"
                    target="_blank"
                    title="点击放大 RDL 材料图片"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- RDL runtime assets are already sized/finalized by the Reading asset pipeline. */}
                    <img
                      alt={`${question.material.title}材料`}
                      className="mt-3 max-h-[34rem] w-full rounded-lg bg-student-bg object-contain"
                      loading="lazy"
                      src={question.material.imageUrl}
                    />
                  </a>
                ) : (
                  <p className="mt-3 rounded-lg bg-student-bg px-3 py-6 text-center text-xs text-student-muted">
                    RDL 材料图片暂不可用。
                  </p>
                )}
              </div>
            ) : null}
          </div>
          <ReadingChoiceAnswerCard question={question} />
        </div>
      ) : null}

      {question.questionType.startsWith("rap_") ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="grid gap-3">
            {question.passage ? (
              <div className="rounded-xl border border-student-border bg-white p-4">
                <p className="text-sm font-semibold text-student-text">
                  {question.passage.title}
                </p>
                <div className="mt-3 grid gap-3 text-sm leading-7 text-student-text">
                  {question.passage.paragraphs.map((paragraph) => (
                    <div
                      className={
                        paragraph.isTarget
                          ? "rounded-lg border border-student-primary-border bg-student-primary-soft/35 p-2"
                          : ""
                      }
                      key={paragraph.paragraphId}
                    >
                      <p className="text-[11px] font-semibold text-student-muted">
                        第 {paragraph.paragraphOrder} 段
                        {paragraph.isTarget ? " · 目标段" : ""}
                      </p>
                      {paragraph.sentences.length > 0 ? (
                        <div className="mt-1 grid gap-1">
                          {paragraph.sentences.map((sentence) => (
                            <p
                              className={
                                sentence.isCorrect
                                  ? "rounded-md bg-emerald-50 px-2 py-1 font-semibold text-emerald-800"
                                  : ""
                              }
                              key={sentence.sentenceId}
                            >
                              <span className="mr-1 text-[11px] font-semibold text-student-muted">
                                {sentence.sentenceOrder}.
                              </span>
                              {sentence.text}
                              {sentence.isCorrect ? " ✓" : ""}
                            </p>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-1 whitespace-pre-wrap">{paragraph.text}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          <div className="grid gap-3">
            {question.questionType === "rap_sentence_insertion" ? (
              <>
                <div className="rounded-xl border border-student-primary-border bg-student-primary-soft/55 p-4">
                  <p className="text-xs font-semibold text-student-primary">待插入句子</p>
                  <p className="mt-2 text-sm font-semibold leading-6 text-student-text">
                    {question.insertSentence || "—"}
                  </p>
                </div>
                <div className="grid gap-2">
                  {question.anchors.map((anchor) => (
                    <div
                      className={
                        anchor.isCorrect
                          ? "rounded-xl border border-emerald-300 bg-emerald-50 p-3"
                          : "rounded-xl border border-student-border bg-white p-3"
                      }
                      key={anchor.anchorId}
                    >
                      <p className="text-sm font-semibold text-student-text">
                        {anchor.label}
                        {anchor.isCorrect ? " ✓" : ""}
                      </p>
                      {anchor.previousSentence ? (
                        <p className="mt-1 text-[11px] leading-5 text-student-muted">
                          前一句：{anchor.previousSentence}
                        </p>
                      ) : null}
                      {anchor.nextSentence ? (
                        <p className="text-[11px] leading-5 text-student-muted">
                          后一句：{anchor.nextSentence}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
                <AnswerCard question={question} />
              </>
            ) : question.questionType === "rap_sentence_selection" ? (
              <>
                {question.correctSentenceText ? (
                  <div className="rounded-xl border border-student-primary-border bg-student-primary-soft/55 p-4">
                    <p className="text-xs font-semibold text-student-primary">正确句子</p>
                    <p className="mt-2 text-sm font-semibold leading-6 text-student-text">
                      {question.correctSentenceText}
                    </p>
                  </div>
                ) : null}
                <AnswerCard question={question} />
              </>
            ) : (
              <ReadingChoiceAnswerCard question={question} />
            )}
          </div>
        </div>
      ) : null}

      {question.questionCategory ? (
        <p className="text-xs text-student-muted">
          当前 RAP 题型分类：{question.questionCategory}
        </p>
      ) : null}
    </div>
  );
}

function ReadingChoiceAnswerCard({
  question
}: {
  question: ReadingQuestionContentView;
}) {
  return (
    <div className="rounded-xl border border-student-border bg-white p-4">
      <p className="text-xs font-semibold text-student-muted">选项与正确答案</p>
      <div className="mt-2 grid gap-2">
        {question.options.length > 0 ? (
          question.options.map((option) => (
            <OptionRow key={option.optionId} option={option} />
          ))
        ) : (
          <p className="text-sm text-student-muted">选项信息暂不可用。</p>
        )}
      </div>
      <AnswerCard question={question} />
    </div>
  );
}

function OptionRow({ option }: { option: ReadingOptionView }) {
  return (
    <div
      className={
        option.isCorrect
          ? "rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2"
          : "rounded-lg border border-student-border bg-white px-3 py-2"
      }
    >
      <p className="text-sm leading-6 text-student-text">
        <span className="mr-1 font-bold">{option.label}.</span>
        {option.text}
        {option.isCorrect ? <span className="ml-1 font-bold text-emerald-700">✓</span> : null}
      </p>
    </div>
  );
}

function AnswerCard({ question }: { question: ReadingQuestionContentView }) {
  return (
    <div className="mt-3 rounded-xl border border-student-primary-border bg-student-primary-soft/55 p-3">
      <p className="text-[11px] font-semibold text-student-primary">正确答案</p>
      <p className="mt-1 text-sm font-semibold leading-6 text-student-text">
        {question.correctAnswerLabel || "—"}
      </p>
      {question.correctAnswerDetail &&
      question.correctAnswerDetail !== question.correctAnswerLabel ? (
        <p className="mt-1 text-xs leading-5 text-student-muted">
          {question.correctAnswerDetail}
        </p>
      ) : null}
    </div>
  );
}

function ReadingErrorGroupRow({
  group,
  label,
  onOpen,
  participantCount
}: {
  group: ReadingErrorAnswerGroup;
  label: string;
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
        <div className="col-span-2 min-w-0 sm:col-span-1">
          <p className="break-words text-sm font-semibold leading-6 text-student-text">
            {label}
          </p>
          {group.rawVariantCount > 1 ? (
            <p className="mt-0.5 text-[11px] text-student-muted">
              共 {formatCount(group.rawVariantCount)} 种原始写法
            </p>
          ) : null}
        </div>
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

function ReadingErrorAnswerStudentsDialog({
  answerGroup,
  category,
  context,
  itemId,
  onClose,
  pointIdentity,
  question,
  range,
  selection,
  tab
}: {
  answerGroup: ReadingErrorAnswerGroup;
  category: string | null;
  context: ReadingDetailContext;
  itemId: string;
  onClose: () => void;
  pointIdentity: string;
  question: ReadingQuestionContentView | undefined;
  range: StatisticsRange;
  selection: ReadingErrorAnswerSelection;
  tab: ReadingMaterialTab;
}) {
  const [students, setStudents] = useState<ReadingErrorAnswerStudent[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(answerGroup.studentCount);
  const [hasMore, setHasMore] = useState(answerGroup.studentCount > 0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const requestId = useRef(0);
  const loadMoreController = useRef<AbortController | null>(null);
  const groupLabel = formatReadingErrorAnswerLabel(answerGroup, question);
  const backHref = readingQuestionDetailHref(itemId, pointIdentity, {
    tab,
    range,
    source: context === "rap-category" ? "category" : "ranking",
    category,
    dimension: context === "rap-category" ? "question_category" : null
  });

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

    fetchAdminStatistics<ReadingErrorAnswerStudentsResponse>(
      readingQuestionErrorStudentsApiPath({
        itemId,
        pointIdentity,
        tab,
        context,
        category,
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
    category,
    context,
    itemId,
    pointIdentity,
    range,
    reloadToken,
    selection,
    tab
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
      const payload = await fetchAdminStatistics<ReadingErrorAnswerStudentsResponse>(
        readingQuestionErrorStudentsApiPath({
          itemId,
          pointIdentity,
          tab,
          context,
          category,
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
        <div className="min-w-0">
          <p className="text-sm font-semibold text-student-primary">错误答案学生名单</p>
          <h2 className="mt-1 break-words text-lg font-bold leading-7 text-student-text">
            {groupLabel}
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
                      source: "reading-question",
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

function QuestionInfoSkeleton() {
  return (
    <div className="grid gap-3" role="status" aria-label="正在加载题目信息">
      <TeacherSkeleton className="h-5 w-2/3" />
      <TeacherSkeleton className="h-20 w-full rounded-xl" />
      <TeacherSkeleton className="h-16 w-full rounded-xl" />
    </div>
  );
}
