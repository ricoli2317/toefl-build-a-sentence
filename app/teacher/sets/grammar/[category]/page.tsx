import { BasGrammarCategoryView } from "@/components/admin/statistics/BasGrammarCategoryView";
import { AdminOnly } from "@/components/RoleGate";
import { TeacherAppShell } from "@/components/teacher/TeacherAppShell";
import { isStatisticsRangeKind } from "@/lib/adminStatistics/range";
import { BAS_STATISTICS_HOME_HREF } from "@/lib/adminStatistics/routes";
import { firstSearchParamValue } from "@/lib/teacherNavigation";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function BasGrammarCategoryPage({
  params,
  searchParams
}: {
  params: { category: string };
  searchParams?: {
    range?: string | string[];
    from?: string | string[];
    to?: string | string[];
  };
}) {
  const category = safeDecode(params.category ?? "").trim();
  const rawRange = firstSearchParamValue(searchParams?.range);
  const rangeKind = isStatisticsRangeKind(rawRange) ? rawRange : "all";
  const from = firstSearchParamValue(searchParams?.from) || null;
  const to = firstSearchParamValue(searchParams?.to) || null;

  return (
    <AdminOnly>
      <TeacherAppShell
        crumbs={[
          { label: "首页", href: "/teacher/dashboard" },
          { label: "套题统计", href: BAS_STATISTICS_HOME_HREF },
          { label: "语法分类" },
          { label: category }
        ]}
        subtitle="查看该语法分类下正确率最低的题目，按单题作答统计。"
        title="语法分类排行"
        wide
      >
        <BasGrammarCategoryView
          category={category}
          initialRange={{ kind: rangeKind, from, to }}
        />
      </TeacherAppShell>
    </AdminOnly>
  );
}
