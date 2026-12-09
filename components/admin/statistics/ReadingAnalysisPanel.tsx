"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpenCheck,
  Clock3,
  Target
} from "lucide-react";
import clsx from "clsx";
import { TeacherCard, TeacherSectionTitle } from "@/components/teacher/TeacherUI";
import {
  fetchAdminStatistics,
  isAbortError,
  statisticsErrorText
} from "@/lib/adminStatistics/client.ts";
import {
  formatCount,
  formatPracticeDuration
} from "@/lib/adminStatistics/format.ts";
import {
  READING_TAB_META,
  readingMaterialTypeInstruction
} from "@/lib/adminStatistics/reading.ts";
import {
  readingAnalysisApiPath,
  readingCategoryHref
} from "@/lib/adminStatistics/readingRoutes.ts";
import type {
  ReadingAnalysisResponse,
  ReadingCategoryDimension,
  ReadingFullSetTypeAnalysis,
  ReadingMaterialCategory,
  ReadingMaterialCategoryAnalysis,
  ReadingQuestionCategoryAnalysis,
  ReadingTab
} from "@/lib/adminStatistics/readingTypes.ts";
import type { StatisticsRange } from "@/lib/adminStatistics/types.ts";
import {
  AccuracyDisplay,
  CompactSkeletonRows,
  EmptyPanel,
  GrammarSampleStateBadge,
  PanelError,
  RankBadge
} from "./BasStatisticsUI";
import {
  ReadingCoverageText,
  ReadingSampleBadge
} from "./ReadingStatisticsUI";

const DEFAULT_VISIBLE_CATEGORIES = 5;

export function ReadingAnalysisPanel({
  enabled,
  homePages,
  homeSearch,
  onRapDimensionChange,
  range,
  rapDimension,
  tab
}: {
  enabled: boolean;
  homePages: number;
  homeSearch: string;
  onRapDimensionChange: (dimension: ReadingCategoryDimension) => void;
  range: StatisticsRange;
  rapDimension: "question_category" | "theme";
  tab: ReadingTab;
}) {
  const [data, setData] = useState<ReadingAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const requestId = useRef(0);

  const dimension = tab === "rap"
    ? rapDimension
    : tab === "ctw"
      ? "theme"
      : tab === "rdl"
        ? "material_type"
        : null;

  useEffect(() => {
    if (!enabled) {
      setData(null);
      setLoading(false);
      setError("");
      return;
    }
    const id = ++requestId.current;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setExpanded(false);
    setData(null);

    fetchAdminStatistics<ReadingAnalysisResponse>(
      readingAnalysisApiPath({ tab, dimension, range }),
      controller.signal
    )
      .then((payload) => {
        if (requestId.current !== id) return;
        setData(payload);
      })
      .catch((loadError) => {
        if (requestId.current !== id || isAbortError(loadError)) return;
        setError(statisticsErrorText(loadError, "阅读专项分析加载失败，请稍后重试。"));
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [enabled, tab, dimension, range, reloadToken]);

  const meta = READING_TAB_META[tab];
  const retry = () => setReloadToken((value) => value + 1);

  return (
    <TeacherCard className="overflow-hidden p-0">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-student-border px-4 py-4 sm:px-5">
        <div>
          <TeacherSectionTitle>专项教学分析</TeacherSectionTitle>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-student-muted">
            {meta.categoryHint}
          </p>
        </div>
        <span className="rounded-full border border-student-primary-border bg-student-primary-soft px-3 py-1 text-[11px] font-semibold text-student-primary">
          {tab === "rap" && rapDimension === "question_category"
            ? "单题口径"
            : tab === "full-set"
              ? "整套子题型口径"
              : "首次练习口径"}
        </span>
      </div>

      {tab === "rap" ? (
        <div className="border-b border-student-border px-4 py-3 sm:px-5">
          <div
            aria-label="RAP 分类口径"
            className="inline-flex rounded-xl border border-student-border bg-student-bg p-1"
            role="tablist"
          >
            <button
              aria-selected={rapDimension === "question_category"}
              className={clsx(
                "min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                rapDimension === "question_category"
                  ? "bg-white text-student-primary shadow-[0_2px_8px_rgba(23,32,51,0.08)]"
                  : "text-student-muted hover:text-student-text"
              )}
              onClick={() => onRapDimensionChange("question_category")}
              role="tab"
              type="button"
            >
              题型分类（单题）
            </button>
            <button
              aria-selected={rapDimension === "theme"}
              className={clsx(
                "min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                rapDimension === "theme"
                  ? "bg-white text-student-primary shadow-[0_2px_8px_rgba(23,32,51,0.08)]"
                  : "text-student-muted hover:text-student-text"
              )}
              onClick={() => onRapDimensionChange("theme")}
              role="tab"
              type="button"
            >
              主题分类（材料）
            </button>
          </div>
        </div>
      ) : null}

      <div className="p-4 sm:p-5">
        {loading ? (
          <CompactSkeletonRows rows={4} />
        ) : error ? (
          <PanelError text={error} onRetry={retry} />
        ) : !data ? (
          <CompactSkeletonRows rows={4} />
        ) : data.kind === "material-categories" ? (
          <MaterialCategoryAnalysis
            data={data}
            expanded={expanded}
            homePages={homePages}
            homeSearch={homeSearch}
            onToggle={() => setExpanded((value) => !value)}
            range={range}
            tab={tab}
          />
        ) : data.kind === "question-categories" ? (
          <QuestionCategoryAnalysis
            data={data}
            expanded={expanded}
            homePages={homePages}
            homeSearch={homeSearch}
            onToggle={() => setExpanded((value) => !value)}
            range={range}
          />
        ) : data.kind === "full-set-types" ? (
          <FullSetTypeAnalysis data={data} />
        ) : null}
      </div>
    </TeacherCard>
  );
}

function MaterialCategoryAnalysis({
  data,
  expanded,
  homePages,
  homeSearch,
  onToggle,
  range,
  tab
}: {
  data: ReadingMaterialCategoryAnalysis;
  expanded: boolean;
  homePages: number;
  homeSearch: string;
  onToggle: () => void;
  range: StatisticsRange;
  tab: ReadingTab;
}) {
  const ranked = data.categories.filter((category) => category.rank !== null);
  const defaultCategories = ranked.slice(0, DEFAULT_VISIBLE_CATEGORIES);
  const visibleCategories = expanded ? data.categories : defaultCategories;
  const canExpand = data.categories.length > defaultCategories.length;

  if (data.categories.length === 0) {
    return <EmptyPanel text="当前范围内还没有可统计的阅读分类。" />;
  }

  return (
    <>
      {visibleCategories.length === 0 ? (
        <EmptyPanel text={`当前范围内还没有达到 ${data.minStudents} 名有效学生门槛的分类。`} />
      ) : (
        <ol className="grid list-none gap-2.5">
          {visibleCategories.map((category) => (
            <MaterialCategoryRow
              category={category}
              dimension={data.dimension}
              homePages={homePages}
              homeSearch={homeSearch}
              key={category.category}
              minStudents={data.minStudents}
              range={range}
              tab={tab}
            />
          ))}
        </ol>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {canExpand ? (
          <button
            className="teacher-button-secondary min-h-9 px-3 py-1.5"
            onClick={onToggle}
            type="button"
          >
            {expanded ? "收起分类" : `展开全部分类（${formatCount(data.categories.length)}）`}
          </button>
        ) : <span />}
        <p className="text-xs text-student-muted">
          分类正确率按首次练习合并得分计算，不是各材料正确率的平均。
        </p>
      </div>
    </>
  );
}

function MaterialCategoryRow({
  category,
  dimension,
  homePages,
  homeSearch,
  minStudents,
  range,
  tab
}: {
  category: ReadingMaterialCategory;
  dimension: "theme" | "material_type";
  homePages: number;
  homeSearch: string;
  minStudents: number;
  range: StatisticsRange;
  tab: ReadingTab;
}) {
  const instruction = dimension === "material_type"
    ? readingMaterialTypeInstruction(category.category)
    : null;
  return (
    <li>
      <Link
        aria-label={`查看 ${category.category} 的分类排行`}
        className="grid gap-3 rounded-xl border border-student-border bg-white p-3.5 transition hover:border-student-primary-border hover:shadow-[0_5px_18px_rgba(52,127,220,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30 sm:grid-cols-[44px_minmax(0,1fr)_200px_24px] sm:items-center"
        href={readingCategoryHref({
          tab,
          dimension,
          category: category.category,
          range,
          home: { search: homeSearch, pages: homePages }
        })}
      >
        <RankBadge label="分类排名" rank={category.rank} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-student-text">{category.category}</p>
            <GrammarSampleStateBadge
              minStudents={minStudents}
              state={category.sampleState}
              studentCount={category.studentCount}
            />
          </div>
          {instruction ? (
            <p className="mt-0.5 truncate text-[11px] text-student-muted" title={instruction}>
              {instruction}
            </p>
          ) : null}
          <p className="mt-1 text-xs leading-5 text-student-muted">
            <ReadingCoverageText
              bank={category.bankItemCount}
              sampled={category.sampledItemCount}
            />
            {" "}· 有效学生 {formatCount(category.studentCount)} 人
            {category.firstAttemptCount > 0
              ? ` · 首次样本 ${formatCount(category.firstAttemptCount)} 份`
              : " · 暂无练习记录"}
          </p>
        </div>
        <AccuracyDisplay
          accuracy={category.accuracy}
          sampleLabel={
            category.firstAttemptCount > 0
              ? `${formatCount(category.studentCount)} 人首次有效`
              : "暂无练习记录"
          }
          tone="compact"
        />
        <ArrowRight
          aria-hidden="true"
          className="hidden text-student-primary sm:block sm:justify-self-end"
          size={17}
        />
        <span className="text-xs font-semibold text-student-primary sm:hidden">
          查看分类排行
        </span>
      </Link>
    </li>
  );
}

function QuestionCategoryAnalysis({
  data,
  expanded,
  homePages,
  homeSearch,
  onToggle,
  range
}: {
  data: ReadingQuestionCategoryAnalysis;
  expanded: boolean;
  homePages: number;
  homeSearch: string;
  onToggle: () => void;
  range: StatisticsRange;
}) {
  const ranked = data.categories.filter((category) => category.rank !== null);
  const defaultCategories = ranked.slice(0, DEFAULT_VISIBLE_CATEGORIES);
  const visibleCategories = expanded ? data.categories : defaultCategories;
  const canExpand = data.categories.length > defaultCategories.length;

  return (
    <>
      <SpecialtyStrip specialty={data.specialty} />
      {data.categories.length === 0 ? (
        <EmptyPanel text="当前范围内还没有可统计的 RAP 题型作答。" />
      ) : visibleCategories.length === 0 ? (
        <EmptyPanel text={`当前范围内还没有达到 ${data.minStudents} 名有效学生门槛的题型。`} />
      ) : (
        <ol className="mt-3 grid list-none gap-2.5">
          {visibleCategories.map((category) => (
            <li key={category.category}>
              <Link
                aria-label={`查看 ${category.category} 的单题排行`}
                className="grid gap-3 rounded-xl border border-student-border bg-white p-3.5 transition hover:border-student-primary-border hover:shadow-[0_5px_18px_rgba(52,127,220,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30 sm:grid-cols-[44px_minmax(0,1fr)_200px_24px] sm:items-center"
                href={readingCategoryHref({
                  tab: "rap",
                  dimension: "question_category",
                  category: category.category,
                  range,
                  home: { search: homeSearch, pages: homePages }
                })}
              >
                <RankBadge label="分类排名" rank={category.rank} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-student-text">{category.category}</p>
                    <GrammarSampleStateBadge
                      minStudents={data.minStudents}
                      state={category.sampleState}
                      studentCount={category.studentCount}
                    />
                  </div>
                  <p className="mt-1 text-xs leading-5 text-student-muted">
                    已练习 {formatCount(category.sampledQuestionCount)} / {formatCount(category.bankQuestionCount)} 题
                    {" "}· 有效学生 {formatCount(category.studentCount)} 人
                    {" "}· 有效作答 {formatCount(category.validAnswers)} 次
                  </p>
                </div>
                <AccuracyDisplay
                  accuracy={category.accuracy}
                  sampleLabel={`${formatCount(category.validAnswers)} 次有效作答`}
                  tone="compact"
                />
                <ArrowRight
                  aria-hidden="true"
                  className="hidden text-student-primary sm:block sm:justify-self-end"
                  size={17}
                />
                <span className="text-xs font-semibold text-student-primary sm:hidden">
                  查看单题排行
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {canExpand ? (
          <button
            className="teacher-button-secondary min-h-9 px-3 py-1.5"
            onClick={onToggle}
            type="button"
          >
            {expanded ? "收起题型" : `展开全部题型（${formatCount(data.categories.length)}）`}
          </button>
        ) : <span />}
        <p className="text-xs text-student-muted">
          单题排名至少需要 {data.minStudents} 名独立有效学生；作答次数不等同于学生人数。
        </p>
      </div>
    </>
  );
}

function SpecialtyStrip({
  specialty
}: {
  specialty: ReadingQuestionCategoryAnalysis["specialty"];
}) {
  return (
    <div className="mb-3 rounded-xl border border-student-border bg-student-bg px-3.5 py-3 text-xs leading-5 text-student-muted">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-student-text">
          <BookOpenCheck aria-hidden="true" size={15} />
          RAP 题型专项
        </span>
        {specialty.practiceCount > 0 ? (
          <>
            <span className="inline-flex items-center gap-1">
              <Target aria-hidden="true" size={13} />
              练习 <strong className="font-semibold text-student-text">{formatCount(specialty.practiceCount)}</strong> 次
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock3 aria-hidden="true" size={13} />
              累计 {formatPracticeDuration(specialty.elapsedSeconds)}
            </span>
            <span>
              合并正确率{" "}
              <strong className="font-semibold text-student-text">
                {specialty.accuracy === null ? "—" : `${Math.round(specialty.accuracy * 1000) / 10}%`}
              </strong>
            </span>
          </>
        ) : (
          <span>所选范围内暂无 RAP 题型专项练习记录。</span>
        )}
      </div>
      <p className="mt-1.5">
        专项练习量独立统计，不计入正式材料或整套 Full Set 的练习量；专项单题作答参与上方单题正确率，但不拼接成完整材料成绩。
      </p>
    </div>
  );
}

function FullSetTypeAnalysis({ data }: { data: ReadingFullSetTypeAnalysis }) {
  const typeLabels: Record<string, string> = {
    ctw: "CTW",
    rdl: "RDL",
    rap: "RAP"
  };
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        {data.types.map((type) => (
          <div
            className="rounded-xl border border-student-border bg-white p-4"
            key={type.practiceType}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-student-text">
                {typeLabels[type.practiceType] ?? type.practiceType}
              </p>
              {type.sampleState === "insufficient" ? (
                <ReadingSampleBadge
                  firstValidStudents={type.studentCount}
                  minStudents={data.minStudents}
                  state="insufficient"
                />
              ) : null}
            </div>
            <div className="mt-3">
              <AccuracyDisplay
                accuracy={type.accuracy}
                sampleLabel={`${formatCount(type.studentCount)} 人有效`}
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-student-muted">
              <span>
                首次完整套题{" "}
                <strong className="font-semibold text-student-text">
                  {formatCount(type.fullSetCount)}
                </strong>{" "}
                套
              </span>
              <span className="text-right">
                得分 {formatCount(type.correctPoints)} / {formatCount(type.totalPoints)}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-xl border border-student-border bg-student-bg px-3.5 py-3 text-xs leading-5 text-student-muted">
        以上成绩来自每名学生历史首次完整 Full Set 内 CTW / RDL / RAP 子题组的实际作答，
        不会使用该学生在独立材料练习中的全局首次成绩；整套题库覆盖{" "}
        <strong className="font-semibold text-student-text">
          {formatCount(data.validFullSetCount)}
        </strong>{" "}
        套。
      </div>
    </>
  );
}
