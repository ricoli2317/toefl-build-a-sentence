import { redirect } from "next/navigation";
import { createServiceSupabase } from "@/lib/supabase/server";

/**
 * Legacy raw-question URL. The canonical question page keys questions by
 * logical identity (`q:01` or `q:<questionId>`), so resolve the old URL's
 * stored set/question ids to that identity when possible. If the item cannot
 * be resolved, fall back to the set statistics page instead of inventing a
 * question identity.
 */
export default async function LegacyTeacherSetQuestionPage({
  params
}: {
  params: { questionId: string; setId: string };
}) {
  const setId = params.setId.trim();
  const questionId = params.questionId.trim();
  const itemId = await resolveItemId(setId);
  if (!itemId) redirect("/teacher/sets");

  const identity = await resolveQuestionIdentity(itemId, questionId);
  if (!identity) {
    redirect(`/teacher/sets/${encodeURIComponent(itemId)}/statistics`);
  }
  redirect(
    `/teacher/sets/${encodeURIComponent(itemId)}/statistics/questions/${encodeURIComponent(identity)}?context=set`
  );
}

async function resolveItemId(setId: string): Promise<string | null> {
  if (!setId) return null;
  try {
    const db = createServiceSupabase();
    const item = await db
      .from("practice_items")
      .select("item_id")
      .eq("item_id", setId)
      .eq("task_type", "build_sentence")
      .maybeSingle();
    if (item.data?.item_id) return String(item.data.item_id);
    const source = await db
      .from("practice_item_sources")
      .select("item_id")
      .eq("source_set_id", setId)
      .eq("task_type", "build_sentence")
      .order("is_canonical", { ascending: false })
      .order("source_id", { ascending: true })
      .limit(1)
      .maybeSingle();
    return source.data?.item_id ? String(source.data.item_id) : null;
  } catch {
    return null;
  }
}

async function resolveQuestionIdentity(
  itemId: string,
  questionId: string
): Promise<string | null> {
  if (!questionId) return null;
  if (/^\d+$/.test(questionId)) {
    return `q:${String(Number(questionId)).padStart(2, "0")}`;
  }
  try {
    const db = createServiceSupabase();
    const sources = await db
      .from("practice_item_sources")
      .select("source_id")
      .eq("item_id", itemId)
      .eq("task_type", "build_sentence");
    if (sources.error || !sources.data || sources.data.length === 0) return null;
    const sourceIds = sources.data
      .map((row) => String((row as { source_id: string }).source_id))
      .filter(Boolean);
    if (sourceIds.length === 0) return null;
    const mapping = await db
      .from("practice_item_question_map")
      .select("logical_question_order")
      .in("source_id", sourceIds)
      .eq("source_question_id", questionId)
      .order("logical_question_order", { ascending: true })
      .limit(1)
      .maybeSingle();
    const order = mapping.data?.logical_question_order;
    return order === null || order === undefined
      ? null
      : `q:${String(Number(order)).padStart(2, "0")}`;
  } catch {
    return null;
  }
}
