import clsx from "clsx";
import { TeacherAccuracyBar, TeacherSkeleton } from "@/components/teacher/TeacherUI";
import type {
  BasRankingSampleState,
  GrammarCategorySampleState
} from "@/lib/adminStatistics/types.ts";

export function RankBadge({
  rank,
  label = "排名"
}: {
  rank: number | null;
  label?: string;
}) {
  if (rank === null) {
    return (
      <span
        aria-label={`${label}：未参与排名`}
        className="inline-flex h-9 min-w-9 items-center justify-center rounded-xl border border-student-border bg-student-bg px-2 text-sm font-bold text-student-muted"
      >
        —
      </span>
    );
  }
  return (
    <span
      aria-label={`${label} ${rank}`}
      className="inline-flex h-9 min-w-9 items-center justify-center rounded-xl bg-student-primary-soft px-2 text-sm font-bold tabular-nums text-student-primary"
    >
      #{rank}
    </span>
  );
}

export function SampleStateBadge({
  state,
  firstValidStudents,
  minSample = 5
}: {
  state: Exclude<BasRankingSampleState, "ranked">;
  firstValidStudents?: number;
  minSample?: number;
}) {
  const text = state === "insufficient"
    ? `样本不足${typeof firstValidStudents === "number" ? `（${firstValidStudents}/${minSample}）` : ""}`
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

export function GrammarSampleStateBadge({
  state,
  studentCount,
  minStudents
}: {
  state: GrammarCategorySampleState;
  studentCount: number;
  minStudents: number;
}) {
  if (state === "ranked") return null;
  return (
    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
      有效学生不足（{studentCount}/{minStudents}）
    </span>
  );
}

export function AccuracyDisplay({
  accuracy,
  sampleLabel,
  tone = "primary"
}: {
  accuracy: number | null;
  sampleLabel?: string;
  tone?: "primary" | "compact";
}) {
  if (accuracy === null) {
    return (
      <div className="flex min-w-[132px] items-center gap-2">
        <span className="text-sm font-semibold text-student-muted">—</span>
        {sampleLabel ? <span className="text-xs text-student-muted">{sampleLabel}</span> : null}
      </div>
    );
  }
  return (
    <div className={clsx("grid gap-1.5", tone === "compact" ? "min-w-[150px]" : "min-w-[180px]")}>
      <TeacherAccuracyBar value={accuracy} />
      {sampleLabel ? (
        <span className="text-[11px] font-medium text-student-muted">{sampleLabel}</span>
      ) : null}
    </div>
  );
}

export function StatisticsSkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="grid gap-2.5" role="status" aria-label="正在加载统计">
      {Array.from({ length: rows }, (_, index) => (
        <div
          className="grid grid-cols-[44px_minmax(0,1fr)] items-center gap-3 rounded-xl border border-student-border bg-white p-3.5 sm:grid-cols-[44px_minmax(0,1fr)_110px_110px_200px]"
          key={index}
        >
          <TeacherSkeleton className="h-9 w-9 rounded-xl" />
          <div className="grid gap-2">
            <TeacherSkeleton className="h-4 w-2/3" />
            <TeacherSkeleton className="h-3 w-1/3" />
          </div>
          <TeacherSkeleton className="hidden h-4 w-16 sm:block" />
          <TeacherSkeleton className="hidden h-4 w-14 sm:block" />
          <TeacherSkeleton className="hidden h-5 w-full sm:block" />
        </div>
      ))}
    </div>
  );
}

export function CompactSkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="grid gap-2" role="status" aria-label="正在加载统计">
      {Array.from({ length: rows }, (_, index) => (
        <div
          className="grid grid-cols-[36px_minmax(0,1fr)_80px] items-center gap-3 rounded-xl border border-student-border bg-white p-3"
          key={index}
        >
          <TeacherSkeleton className="h-8 w-8 rounded-full" />
          <div className="grid gap-1.5">
            <TeacherSkeleton className="h-3.5 w-2/3" />
            <TeacherSkeleton className="h-3 w-1/3" />
          </div>
          <TeacherSkeleton className="h-4 w-full" />
        </div>
      ))}
    </div>
  );
}

export function PanelError({
  text,
  onRetry
}: {
  text: string;
  onRetry: () => void;
}) {
  return (
    <div className="rounded-xl border border-student-error-border bg-student-error-soft p-4">
      <p className="text-sm font-semibold text-student-error" role="alert">{text}</p>
      <button
        className="mt-3 inline-flex min-h-9 items-center rounded-lg border border-student-error-border bg-white px-3 py-1.5 text-sm font-semibold text-student-error hover:bg-student-error-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-student-error/30"
        onClick={onRetry}
        type="button"
      >
        重试
      </button>
    </div>
  );
}

export function EmptyPanel({ text }: { text: string }) {
  return (
    <p className="rounded-xl border border-student-border bg-student-bg px-4 py-6 text-center text-sm text-student-muted">
      {text}
    </p>
  );
}
