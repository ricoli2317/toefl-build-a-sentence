import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AdminOnly } from "@/components/RoleGate";
import { TeacherAppShell } from "@/components/teacher/TeacherAppShell";
import { TeacherCard } from "@/components/teacher/TeacherUI";
import { StudentStatisticsView } from "@/components/admin/statistics/StudentStatisticsView";
import { isStatisticsRangeKind } from "@/lib/adminStatistics/range";
import {
  defaultStudentStatisticsBackHref,
  isStudentStatisticsSource,
  parseStudentStatisticsSource,
  safeStudentStatisticsBackHref,
  studentStatisticsSourceFromBack,
  studentStatisticsSourceLabel
} from "@/lib/adminStatistics/routes";
import { parseStudentAbilityMode } from "@/lib/adminStatistics/studentStatistics";
import { firstSearchParamValue } from "@/lib/teacherNavigation";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function UnifiedStudentStatisticsPage({
  params,
  searchParams
}: {
  params: { studentId: string };
  searchParams?: {
    range?: string | string[];
    from?: string | string[];
    to?: string | string[];
    mode?: string | string[];
    source?: string | string[];
    back?: string | string[];
  };
}) {
  const studentId = safeDecode(params.studentId ?? "").trim();
  const rawRange = firstSearchParamValue(searchParams?.range);
  const rangeKind = isStatisticsRangeKind(rawRange) ? rawRange : "all";
  const from = firstSearchParamValue(searchParams?.from);
  const to = firstSearchParamValue(searchParams?.to);
  const mode = parseStudentAbilityMode(firstSearchParamValue(searchParams?.mode));
  const rawSource = firstSearchParamValue(searchParams?.source);
  const parsedSource = parseStudentStatisticsSource(rawSource);
  const requestedBack = safeStudentStatisticsBackHref(
    firstSearchParamValue(searchParams?.back)
  );
  const backHref =
    requestedBack ??
    defaultStudentStatisticsBackHref(parsedSource);
  const source =
    (isStudentStatisticsSource(rawSource) ? rawSource : null) ??
    studentStatisticsSourceFromBack(requestedBack);
  const backLabel = studentStatisticsSourceLabel(source);
  const readingSource = source === "reading" || source === "reading-question";
  const crumbs: Array<{ label: string; href?: string }> = readingSource
    ? [
        { label: "首页", href: "/teacher/dashboard" },
        { label: "阅读统计", href: "/teacher/reading/statistics" },
        { label: "学生统计" }
      ]
    : [
        { label: "首页", href: "/teacher/dashboard" },
        { label: "BAS 统计", href: "/teacher/sets" },
        { label: "学生统计" }
      ];

  return (
    <AdminOnly>
      <TeacherAppShell
        crumbs={crumbs}
        subtitle="BAS 与阅读统计共用的个人练习、能力与薄弱题分析。"
        title="学生统计分析"
        wide
      >
        {/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          studentId
        ) ? (
          <StudentStatisticsView
            initial={{
              backHref,
              backLabel,
              from,
              mode,
              rangeKind,
              source,
              studentId,
              to
            }}
            key={`${studentId}|${rangeKind}|${from}|${to}|${mode}|${source ?? ""}|${backHref}`}
          />
        ) : (
          <TeacherCard className="p-6 sm:p-8">
            <p className="text-sm font-semibold text-student-primary">学生统计</p>
            <h2 className="mt-2 text-xl font-bold text-student-text">
              学生标识无效，无法加载统计数据
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-student-muted">
              请从 BAS 统计、阅读统计或错误答案学生名单重新进入统一学生统计页面。
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link className="teacher-button-secondary" href={backHref}>
                <ArrowLeft aria-hidden="true" size={16} />
                {backLabel}
              </Link>
              <Link className="teacher-button-secondary" href="/teacher/students">
                返回账号列表
              </Link>
            </div>
          </TeacherCard>
        )}
      </TeacherAppShell>
    </AdminOnly>
  );
}
