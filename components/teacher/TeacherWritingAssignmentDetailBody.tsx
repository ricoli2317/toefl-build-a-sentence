"use client";

import Link from "next/link";
import { useState } from "react";
import {
  CheckCircle2,
  Clock3,
  FilePenLine,
  RefreshCw
} from "lucide-react";
import { TeacherDataError } from "@/components/teacher/TeacherUI";
import { TeacherPopover } from "@/components/teacher/TeacherPopover";
import { TeacherAssignmentOverviewTable } from "@/components/teacher/TeacherAssignmentOverviewTable";
import { SortableTableHeader } from "@/components/teacher/SortableTableHeader";
import { teacherReturnToHref } from "@/lib/teacherNavigation";
import {
  ASSIGNMENT_CARD_CLASS,
  AssignmentDetailHeaderCard,
  AssignmentItemHeading,
  AssignmentProgressText,
  AssignmentStatusBadge
} from "@/components/assignments/AssignmentPresentation";
import {
  collectWritingAssignmentStudentProgress,
  sortWritingAssignmentStudentRows,
  writingAssignmentCardTaskTypeBadges,
  writingAssignmentStudentGradeDisplay,
  writingAssignmentStudentGradeLabel,
  writingAssignmentTitle,
  type WritingAssignmentDetail,
  type WritingAssignmentLifecycleStatus,
  type WritingAssignmentStudentDetail,
  type WritingAssignmentStudentProgressGroup
} from "@/lib/writingAssignments";
import { nextTableSortState, type TableSortState } from "@/lib/tableSorting";
import type { AssignmentOverview } from "@/lib/assignmentOverview";
import {
  teacherAssignmentItemAction,
  teacherAssignmentItemResultHref
} from "@/lib/teacherAssignmentItems";
import { formatAccountForDisplay, formatManagedAccountName } from "@/lib/accountIdentifier";

/**
 * One shared body for every teacher Writing Assignment Detail: the Assignment
 * header card followed by one student completion card per recipient, and one
 * table row per assignment inside each card. Legacy single assignments (direct
 * or class) and Assignment Groups render through this exact path, so the page
 * structure never depends on question count, student count or class linkage.
 *
 * The header keeps only the three shared group states (未完成 / 进行中 /
 * 已完成) plus `X / Y 已完成`; the per-student item rows below keep the full
 * teacher-side status detail and actions.
 */
export function TeacherWritingAssignmentDetailBody({
  actions,
  assignments,
  completedCount,
  createdAt,
  dueAt,
  errorText,
  lifecycleStatus = "active",
  onRefresh,
  overview,
  refreshing = false,
  returnTo,
  title,
  totalCount
}: {
  /** Assignment-level actions (legacy single detail keeps its lifecycle buttons). */
  actions?: React.ReactNode;
  assignments: WritingAssignmentDetail[];
  completedCount: number;
  createdAt: string;
  dueAt: string | null;
  errorText?: string;
  lifecycleStatus?: WritingAssignmentLifecycleStatus;
  onRefresh: () => void;
  /** Assignment Group overview; absent on the legacy single-item detail. */
  overview?: AssignmentOverview;
  refreshing?: boolean;
  returnTo: string;
  /** Assignment / Assignment Group title shown as the main heading. */
  title: string;
  totalCount: number;
}) {
  const students = collectWritingAssignmentStudentProgress(assignments);
  return (
    <div className="grid gap-5" aria-busy={refreshing}>
      <AssignmentDetailHeaderCard
        actions={
          <>
            {actions}
            <button
              className="teacher-button-secondary"
              disabled={refreshing}
              onClick={onRefresh}
              type="button"
            >
              <RefreshCw aria-hidden="true" size={16} />刷新状态
            </button>
          </>
        }
        badges={
          <>
            {writingAssignmentCardTaskTypeBadges(assignments).map((label) => (
              <span className="rounded-full bg-student-primary-soft px-3 py-1 text-xs font-bold text-student-primary" key={label}>
                {label}
              </span>
            ))}
            {assignments[0]?.category_summary ? (
              <span className="rounded-full bg-student-bg px-3 py-1 text-xs font-semibold text-student-muted">
                {assignments[0].category_summary}
              </span>
            ) : null}
            {assignments[0]?.category_total_questions ? (
              <span className="rounded-full bg-student-bg px-3 py-1 text-xs font-bold text-student-muted">
                共 {assignments[0].category_total_questions} 题
              </span>
            ) : null}
            <AssignmentStatusBadge
              completedCount={completedCount}
              lifecycleStatus={lifecycleStatus}
              totalCount={totalCount}
            />
          </>
        }
        meta={
          <>
            <AssignmentProgressText
              className="font-semibold text-student-text"
              completedCount={completedCount}
              totalCount={totalCount}
            />
            <span>截止：{dueAt ? formatDate(dueAt) : "无"}</span>
            <span>布置：{formatDate(createdAt)}</span>
          </>
        }
        title={title}
      />

      {errorText ? <TeacherDataError text={errorText} /> : null}

      {overview ? <TeacherAssignmentOverviewTable overview={overview} /> : null}

      <div className="grid gap-4">
        {students.map((student) => (
          <StudentAssignmentCompletionCard
            key={student.student_id}
            returnTo={returnTo}
            student={student}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * One recipient's completion card. Every column except 操作 is client-sortable;
 * sorting is local to this student's rows and never changes the original
 * Assignment order or its 第 N 篇 numbers.
 */
function StudentAssignmentCompletionCard({
  returnTo,
  student
}: {
  returnTo: string;
  student: WritingAssignmentStudentProgressGroup;
}) {
  const [sort, setSort] = useState<TableSortState>(null);
  const completedStudentItems = student.assignments.filter(
    ({ progress: studentProgress }) => studentProgress.completed
  ).length;
  const indexedRows = student.assignments.map((row, index) => ({
    ...row,
    originalIndex: index
  }));
  const rows = sortWritingAssignmentStudentRows(indexedRows, sort);
  const onSort = (key: string) => setSort((current) =>
    nextTableSortState(current, key)
  );

  return (
    <section className={`${ASSIGNMENT_CARD_CLASS} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-student-text">{formatManagedAccountName(student.student_name, student.student_email)}</h3>
          <p className="mt-1 text-xs text-student-muted">账号：{formatAccountForDisplay(student.student_email) || "—"}</p>
        </div>
        <AssignmentProgressText
          className="rounded-full bg-student-bg px-3 py-1 text-xs font-bold text-student-muted"
          completedCount={completedStudentItems}
          totalCount={student.assignments.length}
        />
      </div>
      <div className="mt-4 overflow-x-auto rounded-xl border border-student-border">
        <table className="w-full min-w-[840px] border-collapse text-left text-sm">
          <thead className="bg-student-bg text-student-muted">
            <tr>
              <SortableTableHeader
                className="px-4 py-3 font-semibold"
                label="题目"
                onSort={onSort}
                sort={sort}
                sortKey="item"
              />
              <SortableTableHeader
                className="px-4 py-3 font-semibold"
                label="截止时间"
                onSort={onSort}
                sort={sort}
                sortKey="due"
              />
              <SortableTableHeader
                className="px-4 py-3 font-semibold"
                label="状态"
                onSort={onSort}
                sort={sort}
                sortKey="status"
              />
              <SortableTableHeader
                className="px-4 py-3 font-semibold"
                label="正确率 / 得分"
                onSort={onSort}
                sort={sort}
                sortKey="grade"
              />
              <th className="px-4 py-3 text-right font-semibold">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-student-border">
            {rows.map(({ assignment, originalIndex, progress: studentProgress }) => (
              <tr key={assignment.assignment_id}>
                <td className="px-4 py-3">
                  <AssignmentItemHeading
                    index={originalIndex}
                    itemType={assignment.task_type}
                    title={assignment.display_name || writingAssignmentTitle(assignment.question_snapshot)}
                  />
                </td>
                <td className="px-4 py-3 text-student-muted">
                  {assignment.due_at ? formatDate(assignment.due_at) : "无"}
                </td>
                <td className="px-4 py-3">
                  <StudentWritingProgressBadge progress={studentProgress} />
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-student-text">
                  {writingAssignmentStudentGradeLabel(
                    writingAssignmentStudentGradeDisplay({
                      grade: studentProgress.grade,
                      publishedScore: studentProgress.published_score,
                      submitted: Boolean(studentProgress.latest_submitted_attempt_id),
                      taskType: assignment.task_type
                    })
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <StudentWritingReviewAction
                    itemType={assignment.task_type}
                    progress={studentProgress}
                    returnTo={returnTo}
                    studentId={student.student_id}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StudentWritingProgressBadge({
  progress
}: {
  progress: WritingAssignmentStudentDetail;
}) {
  const published = progress.latest_review_status === "published";
  const completed = Boolean(progress.completed || published);
  const submitted = Boolean(progress.latest_submitted_attempt_id);
  const label = completed
    ? "已完成"
    : submitted
      ? "已提交，等待批改"
      : progress.has_attempt
        ? "进行中"
        : progress.status === "overdue"
          ? "已逾期"
          : "等待";
  const className = completed
    ? "bg-emerald-50 text-emerald-700"
    : submitted
      ? "bg-amber-50 text-amber-700"
      : progress.status === "overdue"
        ? "bg-student-error-soft text-student-error"
        : "bg-student-primary-soft text-student-primary";
  const Icon = completed ? CheckCircle2 : submitted ? FilePenLine : Clock3;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${className}`}>
      <Icon aria-hidden="true" size={13} />{label}
    </span>
  );
}

/**
 * One shared row action for every item type: WE / AD open the Writing Review
 * workspace (批改), while BAS / CTW / RDL / RAP / Full Set open the existing
 * teacher read-only result page (查看). An unfinished read-only item has no
 * action.
 */
function StudentWritingReviewAction({
  itemType,
  progress,
  returnTo,
  studentId
}: {
  itemType: WritingAssignmentDetail["task_type"];
  progress: WritingAssignmentStudentDetail;
  returnTo: string;
  studentId: string;
}) {
  const action = teacherAssignmentItemAction({
    itemType,
    returnTo,
    student: progress,
    studentId
  });
  if (!action) return <span className="text-student-muted">{progress.has_attempt ? "等待提交" : "—"}</span>;
  const history = progress.available_results ?? [];
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Link
        className="text-sm font-semibold text-student-primary underline-offset-4 hover:text-student-primary-hover hover:underline"
        href={action.href}
      >
        {action.label}
      </Link>
      {history.length > 1 ? (
        <TeacherPopover
          buttonClassName="inline-flex min-h-7 items-center rounded-full border border-student-primary-border bg-white px-2.5 text-xs font-semibold text-student-primary transition hover:border-student-primary hover:bg-student-primary-soft"
          buttonContent={<>历史 {history.length} 次</>}
          menuClassName="min-w-[15rem]"
        >
          {() => (
            <ul className="grid max-h-64 gap-0.5 overflow-y-auto">
              {history.map((result, index) => {
                const href = teacherAssignmentItemResultHref({
                  itemType,
                  result,
                  studentId
                });
                return (
                  <li key={`${result.kind}:${result.id}:${index}`}>
                    {href ? (
                      <Link
                        className="block rounded-lg px-3 py-2 text-sm font-medium text-student-text hover:bg-student-primary-soft"
                        href={teacherReturnToHref(href, returnTo)}
                      >
                        第 {history.length - index} 次 · {result.completed_at ? formatDate(result.completed_at) : "已完成"}
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </TeacherPopover>
      ) : null}
    </div>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("zh-CN", { dateStyle: "medium", timeStyle: "short" });
}
