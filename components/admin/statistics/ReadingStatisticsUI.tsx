"use client";

import clsx from "clsx";
import { READING_TAB_META } from "@/lib/adminStatistics/reading.ts";
import type {
  ReadingSampleState,
  ReadingTab
} from "@/lib/adminStatistics/readingTypes.ts";

export function ReadingTabBar({
  activeTab,
  onChange
}: {
  activeTab: ReadingTab;
  onChange: (tab: ReadingTab) => void;
}) {
  const tabs: ReadingTab[] = ["ctw", "rdl", "rap", "full-set"];
  return (
    <div
      aria-label="阅读统计题型"
      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      role="tablist"
    >
      {tabs.map((tab) => {
        const meta = READING_TAB_META[tab];
        const active = tab === activeTab;
        return (
          <button
            aria-selected={active}
            className={clsx(
              "grid min-h-[68px] content-center gap-0.5 rounded-xl border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30",
              active
                ? "border-student-primary bg-student-primary text-white shadow-[0_6px_18px_rgba(52,127,220,0.18)]"
                : "border-student-border bg-white text-student-text hover:border-student-primary-border hover:bg-student-primary-soft/40"
            )}
            key={tab}
            onClick={() => onChange(tab)}
            role="tab"
            type="button"
          >
            <span className="text-sm font-bold">{meta.label}</span>
            <span
              className={clsx(
                "truncate text-[11px] font-medium",
                active ? "text-white/80" : "text-student-muted"
              )}
            >
              {meta.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function ReadingSampleBadge({
  state,
  firstValidStudents,
  minStudents = 5
}: {
  state: ReadingSampleState;
  firstValidStudents: number;
  minStudents?: number;
}) {
  if (state === "ranked") return null;
  const text = state === "insufficient"
    ? `样本不足（${firstValidStudents}/${minStudents}）`
    : state === "no-scores"
      ? "暂无有效成绩"
      : "暂无练习记录";
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold",
        state === "insufficient"
          ? "border-amber-200 bg-amber-50 text-amber-700"
          : "border-student-border bg-student-bg text-student-muted"
      )}
    >
      {text}
    </span>
  );
}

export function ReadingCoverageText({
  sampled,
  bank,
  unit = "套"
}: {
  sampled: number;
  bank: number;
  unit?: string;
}) {
  return (
    <span>
      已练习 <strong className="font-semibold text-student-text">{sampled}</strong>
      {" "}/ {bank} {unit}
    </span>
  );
}

export function ReadingCountMetric({
  label,
  value
}: {
  label: string;
  value: string;
}) {
  return (
    <div>
      <p className="text-[10px] font-medium text-student-muted">{label}</p>
      <p className="mt-0.5 text-xs font-semibold tabular-nums text-student-text">
        {value}
      </p>
    </div>
  );
}
