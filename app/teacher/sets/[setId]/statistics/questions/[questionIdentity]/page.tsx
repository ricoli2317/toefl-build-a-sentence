import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BasQuestionStatisticsView } from "@/components/admin/statistics/BasQuestionStatisticsView";
import { AdminOnly } from "@/components/RoleGate";
import { TeacherAppShell } from "@/components/teacher/TeacherAppShell";
import { TeacherCard } from "@/components/teacher/TeacherUI";
import { normalizeSearchTerm, parseBasQuestionContext } from "@/lib/adminStatistics/query";
import { isStatisticsRangeKind } from "@/lib/adminStatistics/range";
import {
  BAS_STATISTICS_HOME_HREF,
  basGrammarCategoryHref,
  basSetStatisticsHref,
  basStatisticsHomeHref
} from "@/lib/adminStatistics/routes";
import { firstSearchParamValue } from "@/lib/teacherNavigation";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function BasQuestionStatisticsPage({
  params,
  searchParams
}: {
  params: { questionIdentity: string; setId: string };
  searchParams?: {
    range?: string | string[];
    from?: string | string[];
    to?: string | string[];
    context?: string | string[];
    category?: string | string[];
    back?: string | string[];
    search?: string | string[];
    pages?: string | string[];
  };
}) {
  const itemId = safeDecode(params.setId ?? "").trim();
  const questionIdentity = safeDecode(params.questionIdentity ?? "").trim();
  const context = parseBasQuestionContext(
    firstSearchParamValue(searchParams?.context)
  );
  const category = safeDecode(
    firstSearchParamValue(searchParams?.category)
  ).trim();
  const rawRange = firstSearchParamValue(searchParams?.range);
  const rangeKind = isStatisticsRangeKind(rawRange) ? rawRange : "all";
  const pagesRaw = firstSearchParamValue(searchParams?.pages);
  const pages = /^\d+$/.test(pagesRaw)
    ? Math.min(Math.max(Number(pagesRaw), 1), 20)
    : 1;
  const homeReturn =
    context === "set" && firstSearchParamValue(searchParams?.back) === "home"
      ? {
          search: normalizeSearchTerm(
            firstSearchParamValue(searchParams?.search)
          ),
          pages
        }
      : null;
  const initialRange = {
    kind: rangeKind,
    from: firstSearchParamValue(searchParams?.from) || null,
    to: firstSearchParamValue(searchParams?.to) || null
  };

  return (
    <AdminOnly>
      <TeacherAppShell
        crumbs={[
          { label: "首页", href: "/teacher/dashboard" },
          { label: "套题统计", href: BAS_STATISTICS_HOME_HREF },
          ...(context === "grammar" && category
            ? [{ label: "语法分类", href: basGrammarCategoryHref(category, initialRange) }]
            : [{ label: "套题详情", href: basSetStatisticsHref(itemId, { range: initialRange }) }]),
          { label: "单题详情" }
        ]}
        subtitle="查看题目原貌、对应统计口径与常见错误答案。"
        title="单题统计详情"
        wide
      >
        {!context || (context === "grammar" && !category) ? (
          <TeacherCard className="p-6 sm:p-8">
            <p className="text-sm font-semibold text-student-primary">统计口径缺失</p>
            <h2 className="mt-2 text-xl font-bold text-student-text">
              请从套题详情或语法分类排行进入单题统计
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-student-muted">
              单题详情需要明确的统计上下文。正式套题与语法分类使用不同的作答范围，页面不会在缺少上下文时静默选择其中一种。
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                className="teacher-button-secondary"
                href={basSetStatisticsHref(itemId, { range: initialRange })}
              >
                <ArrowLeft aria-hidden="true" size={16} />
                返回套题详情
              </Link>
              <Link className="teacher-button-secondary" href={basStatisticsHomeHref()}>
                返回 BAS 统计
              </Link>
            </div>
          </TeacherCard>
        ) : (
          <BasQuestionStatisticsView
            category={context === "grammar" ? category : null}
            context={context}
            homeReturn={homeReturn}
            initialRange={initialRange}
            itemId={itemId}
            key={`${itemId}|${questionIdentity}|${context}|${category}|${rangeKind}|${initialRange.from ?? ""}|${initialRange.to ?? ""}`}
            questionIdentity={questionIdentity}
          />
        )}
      </TeacherAppShell>
    </AdminOnly>
  );
}
