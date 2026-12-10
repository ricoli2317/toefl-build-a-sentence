import { readAllSupabaseRows } from "@/lib/supabasePagination";
import { getPreferredUserDisplayName } from "@/lib/userDisplayName";
import { loadWritingAssignmentDisplayNames } from "@/lib/historicalPracticeDisplay";
import {
  assignmentCatalogEntryKey,
  assignmentSnapshotSourceSetId,
  type AssignmentItemType
} from "@/lib/assignmentCatalog";
import { resolveAssignmentCatalogItemIds } from "@/lib/assignmentCatalog.server";
import { loadWritingAssignmentClassRefs } from "@/lib/teacherClasses.server";
import {
  assignmentStudentResult,
  loadAssignmentStudentResults,
  type AssignmentItemGrade
} from "@/lib/assignmentResults.server";
import {
  buildAssignmentOverview,
  type AssignmentOverviewItem
} from "@/lib/assignmentOverview";
import { loadStudentLatestPracticeAt } from "@/lib/assignmentOverview.server";
import { loadWritingReviewSummaries } from "@/lib/writingReviewSummaries.server";
import { loadWritingAssignmentGroupTitles } from "@/lib/writingAssignmentsGroupTitles.server";
import type { WritingQuestion } from "@/lib/writing";
import {
  calculateWritingAssignmentStudentStatus,
  earliestWritingAssignmentSubmission,
  isAssignmentDisplayNameType,
  isLaterWritingAssignmentSubmission,
  isTeacherAssignmentStudentCompleted,
  isWritingReviewItemType,
  writingAssignmentCategoryManifest,
  writingAssignmentTitle,
  type WritingAssignmentCollectionDetail,
  type WritingAssignmentLifecycleStatus,
  type WritingAssignmentQuestionSource,
  type WritingAssignmentStudentDetail
} from "@/lib/writingAssignments";
import {
  chunkValues,
  prepareWritingAssignmentGroupEditMutation,
  requireWritingAssignmentTeacher,
  writingAssignmentClassErrorMessage,
  writingAssignmentJson
} from "@/lib/writingAssignmentsServer";

export const dynamic = "force-dynamic";

type AssignmentRow = {
  assignment_id: string;
  group_id: string;
  group_position: number;
  subject?: "writing" | "reading";
  task_type: AssignmentItemType;
  question_source: WritingAssignmentQuestionSource;
  question_id: string | null;
  question_snapshot: WritingQuestion;
  status: WritingAssignmentLifecycleStatus;
  due_at: string | null;
  created_at: string;
  updated_at: string;
};
type MemberRow = { assignment_id: string; student_id: string; assigned_at: string };
type ProfileRow = { id: string; email: string | null; full_name: string | null };
type AttemptRow = {
  assignment_id: string;
  attempt_id: string;
  user_id: string;
  status: string;
  submitted_at: string | null;
};


export async function GET(
  request: Request,
  { params }: { params: { batchId: string } }
) {
  try {
    const auth = await requireWritingAssignmentTeacher(request);
    if (auth.error) return auth.error;
    if (!auth.supabase || !auth.teacherId) return unauthorized();

    const assignmentsResult = await readAllSupabaseRows<AssignmentRow>((from, to) =>
      auth.supabase!
        .from("writing_assignments")
        .select("assignment_id,group_id,group_position,task_type,question_source,question_id,question_snapshot,status,due_at,created_at,updated_at")
        .eq("group_id", params.batchId)
        .eq("teacher_id", auth.teacherId!)
        .is("deleted_at", null)
        .order("group_position", { ascending: true })
        .range(from, to)
    );
    if (assignmentsResult.error) throw assignmentsResult.error;
    const assignments = assignmentsResult.data ?? [];
    if (assignments.length < 1) return notFound();
    const assignmentIds = assignments.map((assignment) => assignment.assignment_id);
    const reviewAssignmentIds = assignments
      .filter((assignment) => isWritingReviewItemType(assignment.task_type))
      .map((assignment) => assignment.assignment_id);

    const [membersResult, attemptsResult, displayNames, groupTitles, catalogItemIds, classRefs] = await Promise.all([
      readAllSupabaseRows<MemberRow>((from, to) =>
        auth.supabase!
          .from("writing_assignment_students")
          .select("assignment_id,student_id,assigned_at,sort_order")
          .in("assignment_id", assignmentIds)
          .order("sort_order", { ascending: true, nullsFirst: false })
          .order("assigned_at", { ascending: true })
          .order("student_id", { ascending: true })
          .order("assignment_id", { ascending: true })
          .range(from, to)
      ),
      reviewAssignmentIds.length
        ? readAllSupabaseRows<AttemptRow>((from, to) =>
            auth.supabase!
              .from("writing_attempts")
              .select("assignment_id,attempt_id,user_id,status,submitted_at")
              .eq("attempt_kind", "original")
              .in("assignment_id", reviewAssignmentIds)
              .order("submitted_at", { ascending: true, nullsFirst: false })
              .order("attempt_id", { ascending: true })
              .range(from, to)
          )
        : Promise.resolve({ data: [] as AttemptRow[], error: null }),
      loadWritingAssignmentDisplayNames(
        auth.supabase,
        assignments
          .filter((assignment) => isAssignmentDisplayNameType(assignment.task_type))
          .map((assignment) => ({
            assignmentId: assignment.assignment_id,
            fallbackDisplayName: writingAssignmentTitle(assignment.question_snapshot),
            questionSource: assignment.question_source,
            rawQuestionId: assignment.question_id ?? "",
            sourceSetId: assignmentSnapshotSourceSetId(assignment.question_snapshot),
            taskType: assignment.task_type as "email" | "academic_discussion" | "build_sentence"
          }))
      ),
      loadWritingAssignmentGroupTitles(auth.supabase, [params.batchId]),
      resolveAssignmentCatalogItemIds(
        auth.supabase,
        assignments.map((assignment) => ({
          itemType: assignment.task_type,
          questionId: assignment.question_id,
          questionSource: assignment.question_source
        }))
      ),
      loadWritingAssignmentClassRefs(auth.supabase, [params.batchId])
    ]);
    if (membersResult.error || attemptsResult.error) {
      throw membersResult.error ?? attemptsResult.error;
    }
    const members = membersResult.data ?? [];
    const memberStudentIds = Array.from(new Set(members.map((member) => member.student_id)));
    const membersByAssignment = new Map<string, MemberRow[]>();
    for (const member of members) {
      membersByAssignment.set(member.assignment_id, [
        ...(membersByAssignment.get(member.assignment_id) ?? []),
        member
      ]);
    }
    // Optional grading sinks: the shared locator already reads the exact rows
    // that decided completion, so the overview gets their stored grading
    // counts without a second per-item query. Full Set is kept apart because
    // the overview's historical "—" column stays unchanged; the per-student
    // 正确率 / 得分 row reads the same batched Module summary.
    const assignmentGrades = new Map<string, AssignmentItemGrade>();
    const fullSetGrades = new Map<string, AssignmentItemGrade>();
    const [profiles, studentResultMap, latestPracticeAtByStudent] = await Promise.all([
      readProfiles(auth.supabase, memberStudentIds),
      (() => {
        // One lookup row per (assignment, student): each carries the
        // membership's assigned_at so only attempts completed after this
        // Assignment became effective can satisfy it.
        const items = assignments
          .filter((assignment) => !isWritingReviewItemType(assignment.task_type))
          .flatMap((assignment) => {
            const itemId = assignment.question_id;
            if (!itemId) return [];
            return (membersByAssignment.get(assignment.assignment_id) ?? []).map((member) => ({
              assignmentId: assignment.assignment_id,
              // assigned_at is the authoritative boundary; a legacy row without
              // it falls back to the item's created_at instead of "no boundary".
              boundaryAt: member.assigned_at ?? assignment.created_at,
              itemId,
              itemType: assignment.task_type,
              sourceSetId: assignmentSnapshotSourceSetId(assignment.question_snapshot),
              studentId: member.student_id
            }));
          });
        return items.length
          ? loadAssignmentStudentResults({
              db: auth.supabase,
              fullSetGrades,
              grades: assignmentGrades,
              items,
              studentIds: memberStudentIds
            })
          : Promise.resolve(new Map());
      })(),
      loadStudentLatestPracticeAt(auth.supabase, memberStudentIds)
    ]);
    const profileById = new Map(profiles.map((profile) => [profile.id, profile]));

    const attemptStudents = new Set<string>();
    const submissions = new Map<string, string[]>();
    const latestSubmission = new Map<string, AttemptRow>();
    for (const attempt of attemptsResult.data ?? []) {
      const key = assignmentStudentKey(attempt.assignment_id, attempt.user_id);
      attemptStudents.add(key);
      if (attempt.status !== "submitted" || !attempt.submitted_at) continue;
      submissions.set(key, [...(submissions.get(key) ?? []), attempt.submitted_at]);
      const current = latestSubmission.get(key);
      if (!current || isLaterWritingAssignmentSubmission(attempt, current)) {
        latestSubmission.set(key, attempt);
      }
    }
    const reviewStatusByAttemptId = await loadWritingReviewSummaries(
      auth.supabase,
      Array.from(latestSubmission.values(), (attempt) => attempt.attempt_id)
    );

    let completedCount = 0;
    let publishedCount = 0;
    const details = assignments.map((assignment) => {
      const reviewBased = isWritingReviewItemType(assignment.task_type);
      const categoryManifest = writingAssignmentCategoryManifest(assignment.question_snapshot);
      const assignmentMembers = membersByAssignment.get(assignment.assignment_id) ?? [];
      const students: WritingAssignmentStudentDetail[] = assignmentMembers.map((member) => {
        const key = assignmentStudentKey(assignment.assignment_id, member.student_id);
        const firstSubmittedAt = earliestWritingAssignmentSubmission(submissions.get(key) ?? []);
        const latest = latestSubmission.get(key);
        const latestReview = latest
          ? reviewStatusByAttemptId.get(latest.attempt_id) ?? null
          : null;
        const latestReviewStatus = latestReview?.status ?? null;
        const result = assignmentStudentResult(
          studentResultMap,
          assignment.assignment_id,
          member.student_id
        );
        // WE / AD complete only once the review of the latest submission is
        // published; BAS / Reading complete through their own result inside the
        // Assignment's time window.
        const publishedReview = reviewBased && latestReviewStatus === "published";
        const completed = isTeacherAssignmentStudentCompleted({
          hasResult: Boolean(result.available_result),
          itemType: assignment.task_type,
          publishedReview
        });
        const completedAt = reviewBased
          ? firstSubmittedAt
          : result.available_result?.completed_at ?? null;
        if (completed) completedCount += 1;
        if (publishedReview) publishedCount += 1;
        const profile = profileById.get(member.student_id);
        return {
          student_id: member.student_id,
          student_name: getPreferredUserDisplayName({
            email: profile?.email,
            profileFullName: profile?.full_name
          }),
          student_email: profile?.email ?? "",
          assigned_at: member.assigned_at,
          first_submitted_at: completedAt,
          has_attempt: reviewBased ? attemptStudents.has(key) : result.started,
          latest_submitted_attempt_id: reviewBased ? latest?.attempt_id ?? null : null,
          latest_review_status: reviewBased ? latestReviewStatus : null,
          grade: reviewBased || !result.available_result
            ? null
            : assignmentGrades.get(key) ?? fullSetGrades.get(key) ?? null,
          published_score: reviewBased && latestReviewStatus === "published"
            ? latestReview?.score ?? null
            : null,
          available_result: reviewBased ? null : result.available_result,
          available_results: reviewBased ? [] : result.available_results ?? [],
          completed,
          status: calculateWritingAssignmentStudentStatus({
            dueAt: assignment.due_at,
            firstSubmittedAt: completedAt
          })
        };
      });
      const assignmentCompletedCount = students.filter(
        (student) => student.completed
      ).length;
      const assignmentPublishedCount = students.filter(
        (student) => student.latest_review_status === "published"
      ).length;
      return {
        assignment_id: assignment.assignment_id,
        group_id: assignment.group_id,
        group_position: assignment.group_position,
        class_id: classRefs.get(params.batchId)?.class_id ?? null,
        class_name: classRefs.get(params.batchId)?.class_name ?? null,
        catalog_item_id: assignment.question_id
          ? catalogItemIds.get(assignmentCatalogEntryKey({
              item_id: assignment.question_id,
              item_type: assignment.task_type
            })) ?? assignment.question_id
          : undefined,
        task_type: assignment.task_type,
        question_source: assignment.question_source,
        question_id: assignment.question_id,
        question_snapshot: assignment.question_snapshot,
        display_name:
          displayNames.get(assignment.assignment_id)
          ?? writingAssignmentTitle(assignment.question_snapshot),
        category_summary: categoryManifest?.categorySummary ?? null,
        category_total_questions: categoryManifest?.totalQuestions ?? null,
        status: assignment.status,
        due_at: assignment.due_at,
        created_at: assignment.created_at,
        updated_at: assignment.updated_at,
        assigned_count: students.length,
        completed_count: assignmentCompletedCount,
        published_count: assignmentPublishedCount,
        has_attempts: students.some((student) => student.has_attempt),
        has_submitted_attempts: students.some((student) => student.completed),
        students
      };
    });
    const overviewItems: AssignmentOverviewItem[] = details.flatMap((detail) =>
      detail.students.map((student) => {
        const latestReview = student.latest_submitted_attempt_id
          ? reviewStatusByAttemptId.get(student.latest_submitted_attempt_id) ?? null
          : null;
        return {
          assignmentId: detail.assignment_id,
          studentId: student.student_id,
          taskType: detail.task_type,
          // The exact flag rendered by the per-item status badge below.
          completed: Boolean(student.completed),
          grade: assignmentGrades.get(
            assignmentStudentKey(detail.assignment_id, student.student_id)
          ) ?? null,
          writingScore: isWritingReviewItemType(detail.task_type)
            && latestReview?.status === "published"
            ? latestReview.score
            : null
        };
      })
    );
    const overview = buildAssignmentOverview({
      students: memberStudentIds.map((studentId) => {
        const profile = profileById.get(studentId);
        return {
          studentId,
          studentName: getPreferredUserDisplayName({
            email: profile?.email,
            profileFullName: profile?.full_name
          }),
          latestPracticeAt: latestPracticeAtByStudent.get(studentId) ?? null
        };
      }),
      assignments: details.map((detail) => ({
        assignmentId: detail.assignment_id,
        taskType: detail.task_type
      })),
      items: overviewItems
    });
    const assignedCount = Math.max(0, ...details.map((detail) => detail.assigned_count));
    const collection: WritingAssignmentCollectionDetail = {
      collection_id: params.batchId,
      title: groupTitles.get(params.batchId) ?? "",
      assignments: details,
      assigned_count: assignedCount,
      completed_count: completedCount,
      created_at: details[0].created_at,
      overview,
      pending_review_count: Math.max(0, completedCount - publishedCount),
      published_count: publishedCount,
      total_count: details.reduce((count, detail) => count + detail.assigned_count, 0)
    };
    return writingAssignmentJson({ collection });
  } catch (error) {
    console.error("[writing-assignments] collection_load_failed", error);
    return writingAssignmentJson(
      { code: "ASSIGNMENT_LOAD_FAILED", message: "作业详情加载失败，请稍后重试。" },
      { status: 500 }
    );
  }
}

function assignmentStudentKey(assignmentId: string, studentId: string) {
  return `${assignmentId}:${studentId}`;
}

async function readProfiles(
  supabase: NonNullable<Awaited<ReturnType<typeof requireWritingAssignmentTeacher>>["supabase"]>,
  studentIds: string[]
) {
  const rows: ProfileRow[] = [];
  for (const batch of chunkValues(studentIds)) {
    if (!batch.length) continue;
    const result = await readAllSupabaseRows<ProfileRow>((from, to) =>
      supabase
        .from("profiles")
        .select("id,email,full_name")
        .in("id", batch)
        .order("id", { ascending: true })
        .range(from, to)
    );
    if (result.error) throw result.error;
    rows.push(...(result.data ?? []));
  }
  return rows;
}

type GroupEditAssignmentRow = {
  assignment_id: string;
  task_type: AssignmentItemType;
  question_source: WritingAssignmentQuestionSource;
  question_id: string | null;
  question_snapshot: WritingQuestion;
  status: WritingAssignmentLifecycleStatus;
};

/**
 * Whole-group edit for a withdrawn Assignment Group. The payload carries every
 * item (no add/remove) and the RPC applies items, recipients and the lifecycle
 * status in one transaction, so an Email + AD group can never be half edited or
 * split into separate reassignments.
 */
export async function PATCH(
  request: Request,
  { params }: { params: { batchId: string } }
) {
  try {
    const auth = await requireWritingAssignmentTeacher(request);
    if (auth.error) return auth.error;
    if (!auth.supabase || !auth.teacherId) return unauthorized();
    const body = await request.json() as Record<string, unknown>;
    if (body.action !== "edit") {
      return writingAssignmentJson(
        { code: "INVALID_ACTION", message: "无效的作业操作。" },
        { status: 400 }
      );
    }
    const { data: groupAssignments, error: groupError } = await auth.supabase
      .from("writing_assignments")
      .select("assignment_id,task_type,question_source,question_id,question_snapshot,status")
      .eq("group_id", params.batchId)
      .eq("teacher_id", auth.teacherId)
      .is("deleted_at", null)
      .order("group_position", { ascending: true })
      .order("assignment_id", { ascending: true });
    if (groupError) throw groupError;
    const currentItems = (groupAssignments ?? []) as GroupEditAssignmentRow[];
    if (currentItems.length < 1) return notFound();
    if (currentItems.some((item) => item.status !== "withdrawn")) {
      return invalidState("只有已撤回的作业可以编辑。");
    }

    // 撤回 guarantees the whole group has no attempt at all, so a withdrawn
    // edit can add, remove and re-type items. Existing items keep their stable
    // assignment id; new items carry none and are inserted by the RPC.
    const prepared = await prepareWritingAssignmentGroupEditMutation(auth.supabase, body, {
      actor: auth.actor ?? undefined
    });
    // The dedicated category RPC edits exactly one visible manifest item. A
    // group that started as a mixed batch keeps the general edit RPC even when
    // the teacher removes the normal items, because the group still owns more
    // than one visible row until that RPC replaces it atomically.
    if (prepared.categoryAssignment && currentItems.length === 1) {
      const item = prepared.items[0];
      if (!item || prepared.items.length !== 1) throw new Error("INVALID_GROUP_ITEMS");
      const classId = typeof body.classId === "string" ? body.classId.trim() : "";
      const title = typeof body.title === "string" ? body.title : null;
      const { error: categoryEditError } = await auth.supabase.rpc(
        "update_withdrawn_category_assignment_group",
        {
          p_class_id: classId || null,
          p_due_at: prepared.dueAt,
          p_group_id: params.batchId,
          p_item: {
            assignment_id: item.assignmentId,
            question_id: item.questionId,
            question_snapshot: item.questionSnapshot,
            question_source: item.questionSource,
            task_type: item.taskType
          },
          p_legacy_assignment_id: null,
          p_reactivate: body.reactivate === true,
          p_student_ids: classId ? [] : prepared.studentIds,
          p_teacher_id: auth.teacherId,
          p_title: title
        }
      );
      if (categoryEditError) throw categoryEditError;
      return writingAssignmentJson({
        groupId: params.batchId,
        status: body.reactivate === true ? "active" : "withdrawn",
        assignmentIds: item.assignmentId ? [item.assignmentId] : []
      });
    }
    const submittedAssignmentIds = await readSubmittedAttemptAssignmentIds(
      auth.supabase,
      currentItems.map((item) => item.assignment_id)
    );
    const currentById = new Map(currentItems.map((item) => [item.assignment_id, item]));
    const seenItemIds = new Set<string>();
    const rpcItems = prepared.items.map((preparedItem) => {
      if (!preparedItem.assignmentId) return preparedItem;
      const current = currentById.get(preparedItem.assignmentId);
      if (!current || seenItemIds.has(preparedItem.assignmentId)) {
        throw new Error("INVALID_GROUP_ITEMS");
      }
      seenItemIds.add(preparedItem.assignmentId);
      if (!submittedAssignmentIds.has(preparedItem.assignmentId)) return preparedItem;
      // Same frozen-question rule as the single edit route: the submitted item
      // must keep exactly its stored question.
      if (preparedItem.taskType !== current.task_type
        || preparedItem.questionSource !== current.question_source
        || preparedItem.questionId !== current.question_id
        || JSON.stringify(preparedItem.questionSnapshot) !== JSON.stringify(current.question_snapshot)) {
        throw new Error("QUESTION_LOCKED_AFTER_SUBMISSION");
      }
      return {
        ...preparedItem,
        taskType: current.task_type,
        questionSource: current.question_source,
        questionId: current.question_id,
        questionSnapshot: current.question_snapshot
      };
    });

    const classId = typeof body.classId === "string" ? body.classId.trim() : "";
    const title = typeof body.title === "string" ? body.title : null;
    const { error: updateError } = await auth.supabase.rpc(
      "update_withdrawn_writing_assignment_group",
      {
        p_class_id: classId || null,
        p_due_at: prepared.dueAt,
        p_group_id: params.batchId,
        p_items: rpcItems.map((item) => ({
          assignment_id: item.assignmentId,
          task_type: item.taskType,
          question_source: item.questionSource,
          question_id: item.questionId,
          question_snapshot: item.questionSnapshot
        })),
        p_legacy_assignment_id: null,
        p_reactivate: body.reactivate === true,
        p_student_ids: classId ? [] : prepared.studentIds,
        p_teacher_id: auth.teacherId,
        p_title: title
      }
    );
    if (updateError) {
      const message = errorMessage(updateError);
      if (message.includes("QUESTION_LOCKED_AFTER_SUBMISSION")) {
        return invalidState("已有学生提交，题型和题目内容不能修改。");
      }
      if (message.includes("STUDENT_HAS_ATTEMPT") || message.includes("ITEM_HAS_ATTEMPT")) {
        return invalidState("已有草稿或提交记录的学生或题目不能移除。");
      }
      if (message.includes("ASSIGNMENT_GROUP_NOT_WITHDRAWN")) {
        return invalidState("只有已撤回的作业可以编辑或重新布置。");
      }
      if (message.includes("ASSIGNMENT_GROUP_NOT_FOUND")) return notFound();
      if (message.includes("INVALID_GROUP_ITEMS")) {
        return invalidState("作业题目状态已经发生变化，请刷新后重试。");
      }
      if (message.includes("CLASS_NOT_FOUND")
        || message.includes("CLASS_NOT_WRITING_CLASS")
        || message.includes("CLASS_NOT_READING_CLASS")
        || message.includes("CLASS_HAS_NO_MEMBERS")) {
        return writingAssignmentJson(
          { code: "INVALID_ASSIGNMENT", message: writingAssignmentClassErrorMessage(message) },
          { status: 400 }
        );
      }
      if (/^(请选择|请至少|请填写|请输入|所选|截止|一次最多|同一份作业|作业科目|该题型|分类|题目总量|题量)/.test(message)) {
        return writingAssignmentJson({ code: "INVALID_ASSIGNMENT", message }, { status: 400 });
      }
      throw updateError;
    }
    return writingAssignmentJson({
      groupId: params.batchId,
      status: body.reactivate === true ? "active" : "withdrawn",
      assignmentIds: rpcItems.flatMap((item) => item.assignmentId ? [item.assignmentId] : [])
    });
  } catch (error) {
    const message = errorMessage(error);
    if (message.includes("INVALID_CATEGORY_ASSIGNMENT_MANIFEST")) {
      return writingAssignmentJson(
        { code: "INVALID_ASSIGNMENT", message: "分类作业的冻结题目无效，请重新选择分类和题量。" },
        { status: 400 }
      );
    }
    if (message.includes("QUESTION_LOCKED_AFTER_SUBMISSION")) {
      return invalidState("已有学生提交，题型和题目内容不能修改。");
    }
    if (message.includes("STUDENT_HAS_ATTEMPT") || message.includes("ITEM_HAS_ATTEMPT")) {
      return invalidState("已有草稿或提交记录的学生或题目不能移除。");
    }
    if (message.includes("INVALID_GROUP_ITEMS")) {
      return invalidState("作业题目状态已经发生变化，请刷新后重试。");
    }
    if (message.includes("CLASS_NOT_FOUND")
      || message.includes("CLASS_NOT_WRITING_CLASS")
      || message.includes("CLASS_NOT_READING_CLASS")
      || message.includes("CLASS_HAS_NO_MEMBERS")) {
      return writingAssignmentJson(
        { code: "INVALID_ASSIGNMENT", message: writingAssignmentClassErrorMessage(message) },
        { status: 400 }
      );
    }
    if (/^(请选择|请至少|请填写|请输入|所选|截止|一次最多|同一份作业|作业科目|该题型)/.test(message)) {
      return writingAssignmentJson({ code: "INVALID_ASSIGNMENT", message }, { status: 400 });
    }
    console.error("[writing-assignments] group_edit_failed", error);
    return writingAssignmentJson(
      { code: "ASSIGNMENT_UPDATE_FAILED", message: "作业更新失败，请稍后重试。" },
      { status: 500 }
    );
  }
}

async function readSubmittedAttemptAssignmentIds(
  supabase: NonNullable<Awaited<ReturnType<typeof requireWritingAssignmentTeacher>>["supabase"]>,
  assignmentIds: string[]
) {
  const ids = new Set<string>();
  for (const batch of chunkValues(assignmentIds)) {
    if (!batch.length) continue;
    const { data, error } = await supabase
      .from("writing_attempts")
      .select("assignment_id")
      .eq("attempt_kind", "original")
      .in("assignment_id", batch)
      .eq("status", "submitted");
    if (error) throw error;
    for (const row of data ?? []) {
      if (row.assignment_id) ids.add(String(row.assignment_id));
    }
  }
  return ids;
}

function invalidState(message: string) {
  return writingAssignmentJson({ code: "INVALID_ASSIGNMENT_STATE", message }, { status: 409 });
}

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (isRecord(error) && typeof error.message === "string") return error.message;
  return String(error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unauthorized() {
  return writingAssignmentJson({ message: "无权访问教师端作业数据。" }, { status: 401 });
}

function notFound() {
  return writingAssignmentJson(
    { code: "ASSIGNMENT_NOT_FOUND", message: "未找到这项作业。" },
    { status: 404 }
  );
}
