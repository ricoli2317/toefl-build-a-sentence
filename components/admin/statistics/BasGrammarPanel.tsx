"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { TeacherCard, TeacherSectionTitle } from "@/components/teacher/TeacherUI";
import {
  fetchAdminStatistics,
  isAbortError,
  rangeQueryString,
  statisticsErrorText
} from "@/lib/adminStatistics/client.ts";
import {
  formatCount,
  formatPracticeDuration
} from "@/lib/adminStatistics/format.ts";
import { basGrammarCategoryHref } from "@/lib/adminStatistics/routes.ts";
import type {
  BasGrammarCategory,
  BasGrammarOverviewResponse,
  StatisticsRange
} from "@/lib/adminStatistics/types.ts";
import {
  AccuracyDisplay,
  CompactSkeletonRows,
  EmptyPanel,
  GrammarSampleStateBadge,
  PanelError,
  RankBadge
} from "./BasStatisticsUI";

const DEFAULT_VISIBLE_CATEGORIES = 5;

export function BasGrammarPanel({
  enabled,
  range
}: {
  enabled: boolean;
  range: StatisticsRange;
}) {
  const [data, setData] = useState<BasGrammarOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    const id = ++requestId.current;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setExpanded(false);

    fetchAdminStatistics<BasGrammarOverviewResponse>(
      `/api/admin/statistics/bas/grammar?${rangeQueryString(range)}`,
      controller.signal
    )
      .then((payload) => {
        if (requestId.current !== id) return;
        setData(payload);
      })
      .catch((loadError) => {
        if (requestId.current !== id || isAbortError(loadError)) return;
        setError(statisticsErrorText(loadError, "语法专项统计加载失败，请稍后重试。"));
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });

    return () => controller.abort();
  }, [enabled, range, reloadToken]);

  const categories = data?.categories ?? [];
  const ranked = categories.filter((category) => category.rank !== null);
  const defaultCategories = ranked.slice(0, DEFAULT_VISIBLE_CATEGORIES);
  const visibleCategories = expanded ? categories : defaultCategories;
  const canExpand = categories.length > defaultCategories.length;

  return (
    <TeacherCard className="overflow-hidden p-0">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-student-border px-4 py-4 sm:px-5">
        <div>
          <TeacherSectionTitle>BAS 语法专项</TeacherSectionTitle>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-student-muted">
            按语法点对应的单题作答事实统计，不使用整卷正确率。默认展示正确率最低的 5 个分类；有效学生 ≥ {data?.minStudents ?? 5} 人才参与排名。
          </p>
        </div>
        <span className="rounded-full border border-student-primary-border bg-student-primary-soft px-3 py-1 text-[11px] font-semibold text-student-primary">
          单题口径
        </span>
      </div>

      <div className="p-4 sm:p-5">
        {!enabled && !data ? (
          <CompactSkeletonRows rows={4} />
        ) : loading && !data ? (
          <CompactSkeletonRows rows={4} />
        ) : error ? (
          <PanelError text={error} onRetry={() => setReloadToken((value) => value + 1)} />
        ) : categories.length === 0 ? (
          <EmptyPanel text="当前范围内还没有可统计的语法分类作答。" />
        ) : (
          <>
            {visibleCategories.length === 0 ? (
              <EmptyPanel text="当前范围内还没有达到有效学生门槛的语法分类。" />
            ) : (
              <ol className={`grid list-none gap-2.5 transition-opacity ${loading ? "opacity-60" : "opacity-100"}`}>
                {visibleCategories.map((category) => (
                  <GrammarCategoryRow
                    category={category}
                    key={category.name}
                    minStudents={data?.minStudents ?? 5}
                    range={data?.range ?? range}
                  />
                ))}
              </ol>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              {canExpand ? (
                <button
                  className="teacher-button-secondary min-h-10 px-3 py-1.5"
                  onClick={() => setExpanded((value) => !value)}
                  type="button"
                >
                  {expanded
                    ? "收起分类"
                    : `查看更多分类（${formatCount(categories.length)}）`}
                </button>
              ) : <span />}
              <p className="text-xs text-student-muted">
                分类排名按正确率升序；并列名次相同。
              </p>
            </div>
          </>
        )}

        {data ? (
          <div className="mt-4 rounded-xl border border-student-border bg-student-bg px-3.5 py-3 text-xs leading-5 text-student-muted">
            {data.specialty.practiceCount > 0 ? (
              <>
                语法专项练习 <strong className="font-semibold text-student-text">{formatCount(data.specialty.practiceCount)}</strong> 次
                {" "}· 累计 {formatPracticeDuration(data.specialty.elapsedSeconds)}。
                <span className="ml-1">
                  （新会话 {formatCount(data.specialty.sessionPracticeCount)} 次 · 历史记录 {formatCount(data.specialty.legacyPracticeCount)} 次）
                </span>
                {" "}专项练习量与耗时独立展示，不计入正式套题难度和正式套题练习量。
              </>
            ) : (
              <>所选范围内暂无语法专项练习记录；专项练习量不会计入正式套题难度与正式套题练习量。</>
            )}
          </div>
        ) : null}
      </div>
    </TeacherCard>
  );
}

function GrammarCategoryRow({
  category,
  minStudents,
  range
}: {
  category: BasGrammarCategory;
  minStudents: number;
  range: StatisticsRange;
}) {
  return (
    <li>
      <Link
        aria-label={`查看语法分类 ${category.name} 的单题排行`}
        className="grid gap-3 rounded-xl border border-student-border bg-white p-3.5 transition hover:border-student-primary-border hover:shadow-[0_5px_18px_rgba(60,47,119,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30 sm:grid-cols-[44px_minmax(0,1fr)_200px_24px] sm:items-center"
        href={basGrammarCategoryHref(category.name, range)}
      >
        <RankBadge label="分类排名" rank={category.rank} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-student-text">{category.name}</p>
            <GrammarSampleStateBadge
              minStudents={minStudents}
              state={category.sampleState}
              studentCount={category.studentCount}
            />
          </div>
          <p
            className="mt-1 text-xs leading-5 text-student-muted"
            title={`覆盖 ${formatCount(category.itemCount)} 套 · ${formatCount(category.questionCount)} 道题 · 有效学生 ${formatCount(category.studentCount)} 人 · 有效作答 ${formatCount(category.validAnswers)} 次 · 有样本题目 ${formatCount(category.sampledQuestionCount)}`}
          >
            覆盖 {formatCount(category.itemCount)} 套 · {formatCount(category.questionCount)} 道题
            {" "}· 有效学生{" "}
            <span title="当前范围内该分类的有效独立学生人数">
              {formatCount(category.studentCount)} 人
            </span>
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
  );
}
