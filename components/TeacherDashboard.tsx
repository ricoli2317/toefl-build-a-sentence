"use client";

import Link from "next/link";
import {
  BarChart3,
  CircleX,
  CloudUpload,
  FileText,
  Network,
  Target,
  Users
} from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { useCurrentAccount } from "@/components/RoleGate";
import {
  TEACHER_STUDENT_BAS_ANSWER_CACHE_PREFIX,
  TEACHER_STUDENT_BAS_SET_CACHE_PREFIX,
  useTeacherCachedData
} from "@/components/TeacherDataCache";
import { TeacherWorkHome } from "@/components/teacher/TeacherHomeDashboard";
import { AttemptHistoryList } from "@/components/AttemptHistoryList";
import { PracticeResultView, type ResultPayload } from "@/components/PracticeResult";
import { QuestionDisplay } from "@/components/shared/QuestionDisplay";
import { TeacherStudentPracticeWorkspace } from "@/components/teacher/TeacherStudentPracticeSection";
import { useTeacherClassDisplayName } from "@/components/teacher/TeacherNavigationContext";
import { TeacherBreadcrumbs } from "@/components/teacher/TeacherAppShell";
import {
  parseTeacherStudentChildReturnTo,
  teacherReturnToHref,
  teacherStudentChildCrumbs,
  teacherStudentSetDetailsHref,
  type TeacherNavCrumb,
  type TeacherStudentReturnToContext
} from "@/lib/teacherNavigation";
import {
  TeacherCard,
  TeacherDataError,
  TeacherEmptyState,
  TeacherFeatureCard,
  TeacherLoadingRegion,
  TeacherMetricCard,
  TeacherSectionTitle,
  TeacherSkeleton
} from "@/components/teacher/TeacherUI";


export function TeacherHome({ initialTab = "students" }: { initialTab?: "students" | "classes" } = {}) {
  const { role } = useCurrentAccount();
  return role === "admin" ? <AdminPlatformHome /> : <TeacherWorkHome initialTab={initialTab} />;
}

export function AdminPlatformHome() {
  return (
    <div className="mx-auto grid w-full max-w-[1380px] gap-8">
      <section>
        <TeacherSectionTitle>平台管理</TeacherSectionTitle>
        <div className="mt-4 grid gap-5 md:grid-cols-3">
          <TeacherFeatureCard
            description="管理学生账号与教师账号"
            href="/teacher/students"
            icon={Users}
            metric="学生"
            title="账号"
          />
          <TeacherFeatureCard
            description="创建教师账号并调整学生额度"
            href="/teacher/accounts/teachers"
            icon={BarChart3}
            metric="教师"
            title="教师账号"
          />
          <TeacherFeatureCard
            description="分配 Reading / Writing 教师权限"
            href="/admin/student-bindings"
            icon={Network}
            metric="绑定"
            title="教师绑定"
          />
        </div>
      </section>
      <section>
        <TeacherSectionTitle>内容浏览</TeacherSectionTitle>
        <div className="mt-4 grid gap-5 md:grid-cols-3">
          <TeacherFeatureCard
            description="浏览与管理所有题库内容"
            href="/teacher/question-bank"
            icon={FileText}
            metric="题库"
            title="查看所有套题"
          />
          <TeacherFeatureCard
            description="从 CSV 批量导入题目内容"
            href="/teacher/import"
            icon={CloudUpload}
            metric="导入"
            title="导入 CSV"
          />
        </div>
      </section>
      <TeacherCard className="p-5 sm:p-6">
        <TeacherSectionTitle>角色说明</TeacherSectionTitle>
        <p className="mt-3 text-sm text-student-muted">
          Admin 是平台管理员，负责账号与权限管理。作业管理、写作批改、阅读统计等教学工作流仅对普通教师开放。
        </p>
      </TeacherCard>
    </div>
  );
}

export function TeacherStudentSummary({
  initialDate,
  initialTasks,
  returnTo,
  studentId
}: {
  initialDate?: string;
  initialTasks?: string;
  returnTo?: string;
  studentId: string;
}) {
  // The key resets the workspace when the teacher opens another student, so a
  // previous student's date / task filter / subject override never leaks over.
  return (
    <TeacherStudentPracticeWorkspace
      initialDate={initialDate}
      initialTasks={initialTasks}
      key={studentId}
      returnTo={returnTo}
      studentId={studentId}
    />
  );
}

type TeacherStudentSetDetailsPayload = {
  student: {
    studentId: string;
    displayName: string;
    account: string;
  };
  setId: string;
  setTitle: string;
  attempts: Array<{
    attemptId: string;
    correctCount: number;
    totalQuestions: number;
    accuracy: number;
    timeSpentSeconds: number;
    submittedAt: string | null;
  }>;
  answers: Array<{
    attemptAnswerId: string;
    attemptId: string;
    questionId: string;
    questionOrder: number;
    isCorrect: boolean;
    questionTimeSeconds: number | null;
  }>;
  missingAnswerAttemptIds: string[];
};

export function TeacherStudentSetDetails({
  returnTo,
  setId,
  studentId
}: {
  returnTo?: string;
  setId: string;
  studentId: string;
}) {
  const groupId = normalizeAttemptGroupId(setId);
  const studentContext = parseTeacherStudentChildReturnTo(returnTo);
  const className = useTeacherClassDisplayName(studentContext?.classId ?? "");
  const selfHref = teacherReturnToHref(teacherStudentSetDetailsHref(studentId, groupId), returnTo);
  const state = useTeacherCachedData<TeacherStudentSetDetailsPayload>(
    `${TEACHER_STUDENT_BAS_SET_CACHE_PREFIX}:${studentId}:${groupId}`,
    () => loadTeacherStudentSetDetails(studentId, groupId)
  );
  const detail = state.data;

  return (
    <div className="grid gap-5">
      {state.loading ? <TeacherLoadingRegion label="正在加载套题练习记录" /> : null}
      <TeacherBreadcrumbs
        crumbs={teacherStudentChildCrumbs({
          className,
          studentContext,
          studentId,
          studentName: detail?.student.displayName ?? "学生详情",
          tail: [{ label: state.loading ? "套题练习记录" : detail?.setTitle ?? groupId }]
        })}
      />
      {state.error ? <TeacherDataError text={toTeacherErrorMessage(state.error)} /> : null}
      {!state.loading && !state.error && detail ? (
        <>
          <TeacherCard className="p-5">
            <h2 className="text-xl font-bold text-student-text">{detail.setTitle}</h2>
            <p className="mt-1 text-sm text-student-muted">{detail.setId}</p>
          </TeacherCard>
          <AttemptHistoryList
            answers={detail.answers}
            attempts={detail.attempts}
            getAnswerHref={(answer) =>
              teacherReturnToHref(
                `/teacher/students/${studentId}/answers/${answer.attemptAnswerId}`,
                selfHref
              )
            }
            locale="zh-CN"
            missingAnswerAttemptIds={detail.missingAnswerAttemptIds}
            variant="student"
          />
        </>
      ) : null}
    </div>
  );
}

type TeacherStudentAnswerDetailPayload = {
  student: {
    studentId: string;
    displayName: string;
    account: string;
  };
  attempt: {
    attemptId: string;
    setId: string;
    setTitle: string;
    correctCount: number;
    totalQuestions: number;
    accuracy: number;
    timeSpentSeconds: number;
    submittedAt: string;
  };
  initialQuestionId: string;
  answers: Array<{
    attemptAnswerId: string;
    questionId: string;
    questionOrder: number;
    prompt: string;
    submittedOrderText: string;
    displaySubmittedOrderText: string;
    correctOrderText: string;
    sentenceTemplate: string;
    optionsText: string;
    finalSentence: string;
    isCorrect: boolean;
    questionTimeSeconds: number | null;
  }>;
};

export function TeacherStudentQuestionDetail({
  attemptAnswerId,
  returnTo,
  studentId
}: {
  attemptAnswerId: string;
  returnTo?: string;
  studentId: string;
}) {
  const studentContext = parseTeacherStudentChildReturnTo(returnTo);
  const className = useTeacherClassDisplayName(studentContext?.classId ?? "");
  const state = useTeacherCachedData<TeacherStudentAnswerDetailPayload>(
    `${TEACHER_STUDENT_BAS_ANSWER_CACHE_PREFIX}:${studentId}:${attemptAnswerId}`,
    () => loadTeacherStudentAnswerDetail(studentId, attemptAnswerId)
  );
  const detail = state.data;
  const fallbackCrumbs = teacherStudentChildCrumbs({
    className,
    studentContext,
    studentId,
    studentName: "学生详情",
    tail: [{ label: "答题详情" }]
  });

  return (
    <div className="grid gap-5">
      {state.loading ? <TeacherLoadingRegion label="正在加载答题详情" /> : null}
      {state.loading ? <QuestionDetailSkeleton crumbs={fallbackCrumbs} /> : state.error ? (
        <QuestionDetailError crumbs={fallbackCrumbs} text={toTeacherErrorMessage(state.error)} />
      ) : detail ? (
        <TeacherStudentQuestionDetailContent
          className={className}
          detail={detail}
          studentContext={studentContext}
        />
      ) : <TeacherEmptyState text="暂无答题数据。" />}
    </div>
  );
}

function TeacherStudentQuestionDetailContent({
  className,
  detail,
  selectInitialQuestion = true,
  studentContext
}: {
  className: string;
  detail: TeacherStudentAnswerDetailPayload;
  /** false renders the attempt-level result with no question preselected. */
  selectInitialQuestion?: boolean;
  studentContext: TeacherStudentReturnToContext | null;
}) {
  const payload: ResultPayload = {
    attempt: {
      attempt_id: detail.attempt.attemptId,
      set_id: detail.attempt.setId,
      set_title: detail.attempt.setTitle,
      correct_count: detail.attempt.correctCount,
      total_questions: detail.attempt.totalQuestions,
      accuracy: detail.attempt.accuracy,
      time_spent_seconds: detail.attempt.timeSpentSeconds,
      submitted_at: detail.attempt.submittedAt
    },
    total_count: detail.attempt.totalQuestions,
    correct_count: detail.attempt.correctCount,
    accuracy: detail.attempt.accuracy,
    answers: detail.answers.map((answer) => ({
      attempt_answer_id: answer.attemptAnswerId,
      question_id: answer.questionId,
      question_order: answer.questionOrder,
      prompt: answer.prompt,
      submitted_order_text: answer.displaySubmittedOrderText || answer.submittedOrderText,
      correct_order_text: answer.correctOrderText,
      sentence_template: answer.sentenceTemplate,
      options_text: answer.optionsText,
      final_sentence: answer.finalSentence,
      is_correct: answer.isCorrect,
      grammar_tags_text: null,
      question_time_seconds: answer.questionTimeSeconds
    }))
  };
  const initialAnswer = selectInitialQuestion
    ? detail.answers.find((answer) => answer.questionId === detail.initialQuestionId)
      ?? detail.answers[0]
    : undefined;
  const crumbs = teacherStudentChildCrumbs({
    className,
    studentContext,
    studentId: detail.student.studentId,
    studentName: detail.student.displayName,
    // The set-wide attempt list is no longer an entry point: the material name
    // stays as a plain crumb, and the record chain goes result -> question.
    tail: initialAnswer
      ? [
          { label: detail.attempt.setTitle },
          { label: `第 ${initialAnswer.questionOrder} 题` }
        ]
      : [{ label: detail.attempt.setTitle }]
  });

  return (
    <PracticeResultView
      teacherStudentId={detail.student.studentId}
      initialQuestionId={initialAnswer?.questionId}
      navigation={<TeacherBreadcrumbs crumbs={crumbs} />}
      payload={payload}
    />
  );
}

async function loadTeacherStudentSetDetails(studentId: string, groupId: string) {
  return fetchTeacherStudentJson<TeacherStudentSetDetailsPayload>(
    `/api/teacher/students/${encodeURIComponent(studentId)}/bas/sets/${encodeURIComponent(groupId)}`,
    "套题练习记录加载失败。"
  );
}

async function loadTeacherStudentAnswerDetail(studentId: string, attemptAnswerId: string) {
  return fetchTeacherStudentJson<TeacherStudentAnswerDetailPayload>(
    `/api/teacher/students/${encodeURIComponent(studentId)}/answers/${encodeURIComponent(attemptAnswerId)}`,
    "答题详情加载失败。"
  );
}

export function TeacherStudentAttemptResult({
  attemptId,
  returnTo,
  studentId
}: {
  attemptId: string;
  returnTo?: string;
  studentId: string;
}) {
  const studentContext = parseTeacherStudentChildReturnTo(returnTo);
  const className = useTeacherClassDisplayName(studentContext?.classId ?? "");
  const state = useTeacherCachedData<TeacherStudentAnswerDetailPayload>(
    `${TEACHER_STUDENT_BAS_ANSWER_CACHE_PREFIX}:${studentId}:attempt:${attemptId}`,
    () => loadTeacherStudentAttemptResult(studentId, attemptId)
  );
  const detail = state.data;
  const fallbackCrumbs = teacherStudentChildCrumbs({
    className,
    studentContext,
    studentId,
    studentName: "学生详情",
    tail: [{ label: "练习结果" }]
  });

  return (
    <div className="grid gap-5">
      {state.loading ? <TeacherLoadingRegion label="正在加载练习结果" /> : null}
      {state.loading ? <QuestionDetailSkeleton crumbs={fallbackCrumbs} /> : state.error ? (
        <QuestionDetailError crumbs={fallbackCrumbs} text={toTeacherErrorMessage(state.error)} />
      ) : detail ? (
        <TeacherStudentQuestionDetailContent
          className={className}
          detail={detail}
          selectInitialQuestion={false}
          studentContext={studentContext}
        />
      ) : <TeacherEmptyState text="暂无练习数据。" />}
    </div>
  );
}

async function loadTeacherStudentAttemptResult(studentId: string, attemptId: string) {
  return fetchTeacherStudentJson<TeacherStudentAnswerDetailPayload>(
    `/api/teacher/students/${encodeURIComponent(studentId)}/attempts/${encodeURIComponent(attemptId)}`,
    "练习结果加载失败。"
  );
}

async function fetchTeacherStudentJson<T>(path: string, fallbackMessage: string): Promise<T> {
  const supabase = createBrowserSupabase();
  const {
    data: { session }
  } = await supabase.auth.getSession();
  const response = await fetch(path, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${session?.access_token ?? ""}` }
  });
  const payload = (await response.json().catch(() => ({}))) as T & {
    error?: string;
    message?: string;
  };
  if (!response.ok || "error" in payload) {
    throw new Error(payload.error || payload.message || fallbackMessage);
  }
  return payload as T;
}


function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function formatLogicalDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value || "日期未知";
  return `${match[1]}年${Number(match[2])}月${Number(match[3])}日`;
}

const WRONGBOOK_TODAY_GROUP_ID = "wrongbook-today";
const WRONGBOOK_HISTORY_GROUP_ID = "wrongbook-history";

function normalizeAttemptGroupId(setId: string) {
  if (setId === WRONGBOOK_TODAY_GROUP_ID || setId.startsWith("wrongbook-today-")) {
    return WRONGBOOK_TODAY_GROUP_ID;
  }
  if (
    setId === WRONGBOOK_HISTORY_GROUP_ID ||
    setId.startsWith("wrongbook-all-") ||
    setId.startsWith("wrongbook-random-")
  ) {
    return WRONGBOOK_HISTORY_GROUP_ID;
  }
  return setId;
}

function toTeacherErrorMessage(message: string) {
  if (/unauthorized|not authenticated/i.test(message)) return "登录状态已失效，请重新登录。";
  if (/forbidden|teacher role required/i.test(message)) return "当前账号没有教师端访问权限。";
  if (/empty response/i.test(message)) return "数据服务返回了空响应，请稍后重试。";
  if (/invalid json/i.test(message)) return "数据服务返回的数据格式无效，请稍后重试。";
  return /[\u3400-\u9fff]/.test(message) ? message : "数据加载失败，请稍后重试。";
}

function SetTableSkeleton() {
  return (
    <tbody>
      {Array.from({ length: 5 }, (_, rowIndex) => (
        <tr key={rowIndex}>
          {Array.from({ length: 5 }, (_, cellIndex) => (
            <td className="border-t border-student-border px-4 py-4" key={cellIndex}>
              <TeacherSkeleton className={cellIndex === 0 ? "h-5 w-40" : cellIndex === 4 ? "h-5 w-40" : "h-5 w-20"} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

function QuestionDetailSkeleton({ crumbs }: { crumbs: TeacherNavCrumb[] }) {
  return (
    <>
      <TeacherBreadcrumbs crumbs={crumbs} />
      <TeacherCard className="p-5"><TeacherSkeleton className="h-6 w-48" /><TeacherSkeleton className="mt-5 h-32 w-full" /></TeacherCard>
      <TeacherCard className="p-5"><TeacherSectionTitle>答题情况</TeacherSectionTitle><TeacherSkeleton className="mt-4 h-44 w-full" /></TeacherCard>
    </>
  );
}

function QuestionDetailError({ crumbs, text }: { crumbs: TeacherNavCrumb[]; text: string }) {
  return (
    <>
      <TeacherBreadcrumbs crumbs={crumbs} />
      <TeacherCard className="p-5"><TeacherSectionTitle>练习概览</TeacherSectionTitle><div className="mt-4"><TeacherDataError text={text} /></div></TeacherCard>
      <TeacherCard className="p-5"><TeacherSectionTitle>答题情况</TeacherSectionTitle><p className="mt-4 text-sm text-student-muted">答题数据暂时无法显示。</p></TeacherCard>
    </>
  );
}

function QuestionAccuracySkeleton() {
  return (
    <div className="mt-6 grid gap-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
      {Array.from({ length: 5 }, (_, index) => <TeacherSkeleton className="h-[140px] w-full rounded-2xl" key={index} />)}
    </div>
  );
}

function QuestionStatisticsSkeleton() {
  return (
    <>
      <TeacherCard className="p-5"><TeacherSkeleton className="h-5 w-20" /><TeacherSkeleton className="mt-3 h-7 w-64" /><TeacherSkeleton className="mt-6 h-28 w-full" /></TeacherCard>
      <TeacherCard className="border-student-primary-border bg-student-primary-soft/55 p-5"><p className="text-sm font-semibold text-student-primary">正确答案</p><TeacherSkeleton className="mt-3 h-6 w-3/4" /></TeacherCard>
      <div className="grid gap-5 sm:grid-cols-3">
        <TeacherMetricCard icon={Target} label="平均正确率" value={<TeacherSkeleton className="h-8 w-16" />} />
        <TeacherMetricCard icon={FileText} label="总作答次数" value={<TeacherSkeleton className="h-8 w-14" />} />
        <TeacherMetricCard icon={CircleX} label="错误次数" tone="warning" value={<TeacherSkeleton className="h-8 w-14" />} />
      </div>
      <TeacherCard className="p-6"><TeacherSectionTitle>常见错误答案</TeacherSectionTitle><TeacherSkeleton className="mt-4 h-24 w-full" /></TeacherCard>
    </>
  );
}

function QuestionStatisticsError({ text }: { text: string }) {
  return (
    <>
      <TeacherCard className="p-5"><TeacherDataError text={text} /></TeacherCard>
      <TeacherCard className="border-student-primary-border bg-student-primary-soft/55 p-5"><p className="text-sm font-semibold text-student-primary">正确答案</p><p className="mt-3 text-sm text-student-muted">题目数据暂时无法显示。</p></TeacherCard>
      <div className="grid gap-5 sm:grid-cols-3">
        <TeacherMetricCard icon={Target} label="平均正确率" value="—" />
        <TeacherMetricCard icon={FileText} label="总作答次数" value="—" />
        <TeacherMetricCard icon={CircleX} label="错误次数" tone="warning" value="—" />
      </div>
      <TeacherCard className="p-6"><TeacherSectionTitle>常见错误答案</TeacherSectionTitle><p className="mt-4 text-sm text-student-muted">错误答案数据暂时无法显示。</p></TeacherCard>
    </>
  );
}

function groupBy<T>(items: T[], getKey: (item: T) => string) {
  return items.reduce((groups, item) => {
    const key = getKey(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
    return groups;
  }, new Map<string, T[]>());
}
