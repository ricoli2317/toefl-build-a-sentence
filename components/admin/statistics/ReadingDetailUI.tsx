"use client";

import clsx from "clsx";
import { READING_TAB_META } from "@/lib/adminStatistics/reading.ts";
import type {
  ReadingDetailContext,
  ReadingMaterialTab,
  ReadingPointSampleState
} from "@/lib/adminStatistics/readingTypes.ts";
import { RankBadge } from "./BasStatisticsUI";

export function ReadingTypeBadge({ tab }: { tab: ReadingMaterialTab }) {
  return (
    <span className="inline-flex items-center rounded-full border border-student-primary-border bg-student-primary-soft px-2.5 py-1 text-[11px] font-semibold text-student-primary">
      {READING_TAB_META[tab].label}
    </span>
  );
}

export function ReadingPointSampleBadge({
  state
}: {
  state: ReadingPointSampleState;
}) {
  if (state === "scored") return null;
  const text = state === "no-records"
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

export function ReadingMetric({
  label,
  note,
  value
}: {
  label: string;
  note?: string;
  value: string;
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold text-student-muted">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-student-text">{value}</p>
      {note ? <p className="mt-0.5 text-[11px] text-student-muted">{note}</p> : null}
    </div>
  );
}

export function ReadingDetailContextBadge({
  category,
  context,
  rank
}: {
  category: string | null;
  context: ReadingDetailContext;
  rank: number | null;
}) {
  if (context === "rap-category") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700">
          RAP 题型分类口径{category ? ` · ${category}` : ""}
        </span>
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-student-muted">
          分类排名
          <RankBadge label="分类排名" rank={rank} />
        </span>
      </div>
    );
  }
  return (
    <span className="inline-flex rounded-full border border-student-primary-border bg-student-primary-soft px-3 py-1.5 text-xs font-semibold text-student-primary">
      材料首次练习口径
    </span>
  );
}

export function ReadingScopeToggle({
  onChange,
  value
}: {
  onChange: (value: "all" | "first") => void;
  value: "all" | "first";
}) {
  return (
    <div
      aria-label="错误答案统计范围"
      className="flex gap-1.5"
      role="group"
    >
      <button
        aria-pressed={value === "all"}
        className={scopeButtonClass(value === "all")}
        onClick={() => onChange("all")}
        type="button"
      >
        全部练习
      </button>
      <button
        aria-pressed={value === "first"}
        className={scopeButtonClass(value === "first")}
        onClick={() => onChange("first")}
        type="button"
      >
        首次练习
      </button>
    </div>
  );
}

export function ReadingDetailNote({
  children,
  tone = "neutral"
}: {
  children: React.ReactNode;
  tone?: "neutral" | "info" | "warning";
}) {
  return (
    <p
      className={clsx(
        "rounded-xl border px-3.5 py-2.5 text-xs leading-5",
        tone === "info"
          ? "border-student-primary-border bg-student-primary-soft/60 text-student-primary"
          : tone === "warning"
            ? "border-amber-200 bg-amber-50 text-amber-800"
            : "border-student-border bg-student-bg text-student-muted"
      )}
    >
      {children}
    </p>
  );
}

function scopeButtonClass(active: boolean) {
  return active
    ? "inline-flex min-h-9 items-center justify-center rounded-[10px] border border-student-primary bg-student-primary px-3 py-1.5 text-xs font-semibold text-white"
    : "teacher-button-secondary min-h-9 px-3 py-1.5 text-xs";
}
