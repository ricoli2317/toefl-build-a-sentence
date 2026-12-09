"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import clsx from "clsx";
import { TeacherAccuracyBar } from "@/components/teacher/TeacherUI";
import { formatCount, formatDurationSeconds } from "@/lib/adminStatistics/format.ts";
import {
  STUDENT_ABILITY_MODES,
  studentAbilityModeLabel,
  type StudentAbilityMode,
  type StudentAbilityType
} from "@/lib/adminStatistics/studentStatistics.ts";

export function formatStudentDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

export function studentPracticeTypeLabel(value: string): string {
  const normalized = String(value ?? "").trim();
  if (normalized === "bas") return "BAS";
  if (normalized === "ctw") return "CTW";
  if (normalized === "rdl") return "RDL";
  if (normalized === "rap") return "RAP";
  if (normalized === "full_set") return "Full Set";
  if (normalized === "bas_grammar") return "BAS 语法专项";
  if (normalized === "rap_category") return "RAP 题型专项";
  return normalized || "练习";
}

export function historyRecordKindLabel(value: string): string {
  if (value === "bas_formal") return "BAS 正式练习";
  if (value === "reading_independent") return "阅读独立练习";
  if (value === "reading_full_set") return "Full Set 整套";
  if (value === "bas_grammar") return "BAS 语法专项";
  if (value === "rap_category") return "RAP 题型专项";
  return "练习记录";
}

export function StudentModeSwitch({
  mode,
  onChange
}: {
  mode: StudentAbilityMode;
  onChange: (mode: StudentAbilityMode) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold text-student-muted">能力统计模式</span>
      <div
        aria-label="能力统计模式"
        className="flex flex-wrap gap-1.5"
        role="group"
      >
        {STUDENT_ABILITY_MODES.map((value) => (
          <button
            aria-pressed={mode === value}
            className={
              mode === value
                ? "inline-flex min-h-10 items-center justify-center rounded-[10px] border border-student-primary bg-student-primary px-3 py-1.5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(107,92,246,0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
                : "teacher-button-secondary min-h-10 px-3 py-1.5"
            }
            key={value}
            onClick={() => onChange(value)}
            type="button"
          >
            {studentAbilityModeLabel(value)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function StudentMetricCard({
  hint,
  label,
  value
}: {
  hint?: string;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-student-border bg-white p-4">
      <p className="text-xs font-semibold text-student-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-student-text">{value}</p>
      {hint ? <p className="mt-1 text-[11px] leading-5 text-student-muted">{hint}</p> : null}
    </div>
  );
}

export function StudentAccuracy({
  accuracy,
  emptyText = "暂无有效成绩"
}: {
  accuracy: number | null;
  emptyText?: string;
}) {
  if (accuracy === null) {
    return <span className="text-xs font-semibold text-student-muted">{emptyText}</span>;
  }
  return (
    <div className="grid min-w-[130px] gap-1.5">
      <TeacherAccuracyBar value={accuracy} />
    </div>
  );
}

export function StudentSampleBadge({
  samples,
  unit = "样本"
}: {
  samples: number;
  unit?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums",
        samples <= 1
          ? "border-amber-200 bg-amber-50 text-amber-700"
          : "border-student-border bg-student-bg text-student-muted"
      )}
    >
      {unit} {formatCount(samples)}
    </span>
  );
}

export function StudentElapsedText({
  elapsedSeconds,
  timedCount,
  untimedCount
}: {
  elapsedSeconds: number | null | undefined;
  timedCount: number;
  untimedCount: number;
}) {
  if (!timedCount) {
    return (
      <span className="text-xs text-student-muted">
        暂无可靠耗时{untimedCount > 0 ? `（${formatCount(untimedCount)} 次缺少计时）` : ""}
      </span>
    );
  }
  return (
    <span className="text-xs text-student-muted">
      有效耗时 {formatDurationSeconds(elapsedSeconds)}
      {untimedCount > 0 ? ` · 另有 ${formatCount(untimedCount)} 次缺少可靠耗时` : ""}
    </span>
  );
}

export function StudentPracticeTypeBadge({
  practiceType
}: {
  practiceType: string;
}) {
  return (
    <span className="inline-flex items-center rounded-full border border-student-border bg-student-bg px-2 py-0.5 text-[11px] font-semibold text-student-muted">
      {studentPracticeTypeLabel(practiceType)}
    </span>
  );
}

export function StudentPagination({
  hasMore,
  loading,
  onNext,
  onPrevious,
  page,
  pageSize,
  total
}: {
  hasMore: boolean;
  loading: boolean;
  onNext: () => void;
  onPrevious: () => void;
  page: number;
  pageSize: number;
  total: number;
}) {
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-student-muted tabular-nums">
        第 {page} / {totalPages} 页 · 共 {formatCount(total)} 条
      </p>
      <div className="flex items-center gap-2">
        <button
          className="teacher-button-secondary min-h-9 px-3 py-1.5"
          disabled={loading || page <= 1}
          onClick={onPrevious}
          type="button"
        >
          <ChevronLeft aria-hidden="true" size={15} />
          上一页
        </button>
        <button
          className="teacher-button-secondary min-h-9 px-3 py-1.5"
          disabled={loading || !hasMore}
          onClick={onNext}
          type="button"
        >
          下一页
          <ChevronRight aria-hidden="true" size={15} />
        </button>
      </div>
    </div>
  );
}

export function StudentAbilityTypeLabel({
  practiceType
}: {
  practiceType: StudentAbilityType;
}) {
  return <>{studentPracticeTypeLabel(practiceType)}</>;
}
