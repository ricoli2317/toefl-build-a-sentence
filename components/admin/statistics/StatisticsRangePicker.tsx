"use client";

import { RotateCcw } from "lucide-react";
import type { StatisticsRangeKind } from "@/lib/adminStatistics/types.ts";

const RANGE_OPTIONS: Array<{ value: StatisticsRangeKind; label: string }> = [
  { value: "all", label: "全部时间" },
  { value: "7d", label: "最近 7 天" },
  { value: "30d", label: "最近 30 天" },
  { value: "90d", label: "最近 90 天" },
  { value: "custom", label: "自定义范围" }
];

/**
 * Shared Beijing-calendar range control for the Phase 2 home and Phase 3
 * detail pages. It only changes the requested range; every page keeps its own
 * request-generation guard before applying the response.
 */
export function StatisticsRangePicker({
  customFrom,
  customTo,
  error,
  onCustomFromChange,
  onCustomToChange,
  onRangeKindChange,
  onReset,
  rangeKind,
  resetLabel = "重置时间范围",
  showReset = false
}: {
  customFrom: string;
  customTo: string;
  error?: string;
  onCustomFromChange: (value: string) => void;
  onCustomToChange: (value: string) => void;
  onRangeKindChange: (value: StatisticsRangeKind) => void;
  onReset?: () => void;
  rangeKind: StatisticsRangeKind;
  resetLabel?: string;
  showReset?: boolean;
}) {
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div
          aria-label="选择统计时间范围"
          className="flex flex-wrap gap-1.5"
          role="group"
        >
          {RANGE_OPTIONS.map((option) => (
            <button
              aria-pressed={rangeKind === option.value}
              className={
                rangeKind === option.value
                  ? "inline-flex min-h-10 items-center justify-center rounded-[10px] border border-student-primary bg-student-primary px-3 py-1.5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(107,92,246,0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-primary/30"
                  : "teacher-button-secondary min-h-10 px-3 py-1.5"
              }
              key={option.value}
              onClick={() => onRangeKindChange(option.value)}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
        {rangeKind === "custom" ? (
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="开始日期"
              className="teacher-input w-[145px]"
              onChange={(event) => onCustomFromChange(event.target.value)}
              type="date"
              value={customFrom}
            />
            <span className="text-xs font-semibold text-student-muted">至</span>
            <input
              aria-label="结束日期"
              className="teacher-input w-[145px]"
              onChange={(event) => onCustomToChange(event.target.value)}
              type="date"
              value={customTo}
            />
          </div>
        ) : null}
        {showReset && onReset ? (
          <button
            className="teacher-button-secondary ml-auto min-h-10 px-3 py-1.5"
            onClick={onReset}
            type="button"
          >
            <RotateCcw aria-hidden="true" size={15} />
            {resetLabel}
          </button>
        ) : null}
      </div>
      {rangeKind === "custom" && (!customFrom || !customTo) ? (
        <p className="text-sm font-medium text-student-muted">
          请选择开始和结束日期；两项都有效后才会刷新统计。
        </p>
      ) : error ? (
        <p className="text-sm font-semibold text-student-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
