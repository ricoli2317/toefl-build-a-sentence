import {
  type AcademicDiscussionQuestion,
  type AcademicDiscussionProfessorAvatarType,
  type AcademicDiscussionStudentAvatarType,
  type EmailQuestion,
  type WritingQuestion,
  type WritingTaskType
} from "./writing.ts";
import {
  assignmentItemTypeLabel,
  assignmentSubjectLabel,
  isAssignmentItemType,
  isCategoryAssignmentItemType,
  type AssignmentItemSnapshot,
  type AssignmentItemType,
  type AssignmentSubject
} from "./assignmentCatalog.ts";
import {
  isProfessorAvatarType,
  isStudentAvatarType
} from "./academicDiscussionAvatars.ts";
import {
  categoryAssignmentManifestFromSnapshot,
  type CategoryAssignmentManifest
} from "./categoryAssignment.ts";
import type { AssignmentOverview } from "./assignmentOverview.ts";
import {
  sortTableRows,
  sortableTimestamp,
  type TableSortState,
  type TableSortValue
} from "./tableSorting.ts";

export type WritingAssignmentQuestionSource = "question_bank" | "custom";
export type WritingAssignmentPracticeResolution = {
  questionSource: WritingAssignmentQuestionSource;
  rawQuestionId: string | null;
  historicalPracticeItemId: string | null;
  publicPracticeItemId: string | null;
  publicMappingAvailable: boolean;
};
export type WritingAssignmentLifecycleStatus = "active" | "withdrawn";
export type WritingAssignmentRecipient = {
  student_id: string;
  student_name: string;
};
export type WritingAssignmentStudentStatus =
  | "pending"
  | "completed"
  | "overdue"
  | "late_completed";

export type WritingAssignmentSummary = {
  assignment_id: string;
  group_id: string | null;
  group_position: number | null;
  /** Persisted Assignment Group title. Historical groups may still be null. */
  group_title?: string | null;
  /** Assignment subject: 写作 or 阅读 (new column; historical rows are writing). */
  subject?: AssignmentSubject;
  task_type: AssignmentItemType;
  question_source: WritingAssignmentQuestionSource;
  question_id: string | null;
  question_snapshot: WritingQuestion;
  display_name?: string;
  status: WritingAssignmentLifecycleStatus;
  due_at: string | null;
  created_at: string;
  assigned_count: number;
  completed_count: number;
  published_count: number;
  has_attempts: boolean;
  single_student_latest_submitted_attempt_id: string | null;
  single_student_latest_review_status: "reviewing" | "published" | null;
  has_overdue_students: boolean;
  /** Recipients in assigned_at/student_id order; first item is the card name. */
  recipients?: WritingAssignmentRecipient[];
  /** Class association of the Assignment Group; null for direct assignments. */
  class_id?: string | null;
  /** Current class name (display only; historical titles never rewrite). */
  class_name?: string | null;
  /** Category Assignment summary from the frozen manifest (teacher cards/rows). */
  category_summary?: string | null;
  category_total_questions?: number | null;
};

/** Stored grading counts of one existing read-only result. */
export type WritingAssignmentStudentGrade = {
  correct: number;
  total: number;
};

export type WritingAssignmentStudentDetail = {
  student_id: string;
  student_name: string;
  student_email: string;
  assigned_at: string;
  first_submitted_at: string | null;
  has_attempt: boolean;
  latest_submitted_attempt_id: string | null;
  latest_review_status: "reviewing" | "published" | null;
  status: WritingAssignmentStudentStatus;
  /**
   * Stored grading of the exact latest valid read-only result (BAS / CTW /
   * RDL / RAP / Full Set) that the row's 查看 action opens. Missing historical
   * grading stays null and renders as `—`, never as 0%.
   */
  grade?: WritingAssignmentStudentGrade | null;
  /**
   * WE / AD only: the published final teacher score (0-5) of the latest
   * submission. AI scores and unpublished drafts never enter this field.
   */
  published_score?: number | null;
  /**
   * True when the student finished this item, whatever its type. Writing items
   * complete by submitting; read-only items (BAS / Reading) complete through
   * their own practice flow.
   */
  completed?: boolean;
  /**
   * Existing teacher-side result identity for item types that are read-only
   * (BAS / CTW / RDL / RAP / Full Set). The Assignment Detail only locates the
   * student's own existing result; it never creates one.
   */
  available_result?: TeacherAssignmentItemResult | null;
  /** Category Assignments: completed sessions, newest first, including Retakes. */
  available_results?: TeacherAssignmentItemResult[] | null;
};

export type TeacherAssignmentItemResult = {
  kind: "bas_set" | "bas_category" | "reading_attempt" | "reading_category" | "reading_full_set";
  id: string;
  completed_at: string | null;
  /**
   * BAS only: the student's latest submitted attempt of that set. The teacher
   * 套题记录 route is keyed by `id` (the raw set id), while the student result
   * route is keyed by this attempt id.
   */
  attempt_id?: string | null;
};

export type StudentWritingAssignmentSummary = {
  assignment_id: string;
  group_id: string | null;
  group_position: number | null;
  /** Persisted Assignment Group title. Historical groups may still be null. */
  group_title?: string | null;
  assigned_at: string;
  created_at: string;
  draft_attempt_id: string | null;
  draft_writing_mode: "exam" | "practice" | null;
  due_at: string | null;
  display_name?: string;
  title?: string;
  first_submitted_at: string | null;
  latest_submitted_attempt_id: string | null;
  published_review_attempt_id: string | null;
  /**
   * The student's own completed result for read-only item types (BAS / CTW /
   * RDL / RAP / Full Set). This stays the existing attempt identity of that
   * item's own practice result (`attempts.attempt_id` /
   * `reading_attempts.attempt_id` / `reading_full_set_attempts.attempt_id`);
   * no Assignment-specific attempt is ever created.
   */
  latest_result_attempt_id?: string | null;
  /** Any existing draft / in-progress practice row for a read-only item. */
  has_started_result?: boolean;
  question_id: string;
  /**
   * BAS only: the raw question set of the existing student practice session
   * route (`/student/practice/{source_set_id}`). It comes from the persisted
   * Assignment snapshot, never from a newly invented identity.
   */
  source_set_id?: string | null;
  question_snapshot?: WritingQuestion | AssignmentItemSnapshot;
  question_source: WritingAssignmentQuestionSource;
  status: WritingAssignmentLifecycleStatus;
  student_status: WritingAssignmentStudentStatus;
  submitted_attempt_count: number;
  task_type: AssignmentItemType;
  category_summary?: string | null;
  category_total_questions?: number | null;
};

export type StudentWritingAssignmentCalendarItem = {
  assignment_id: string;
  assignment_date: string;
  task_type: AssignmentItemType;
  title: string;
};

export type StudentWritingAssignmentCalendarPayload = {
  assignments: StudentWritingAssignmentCalendarItem[];
  month: string;
  error?: string;
};

export type StudentWritingAssignmentsPayload = {
  assignments: StudentWritingAssignmentSummary[];
  error?: string;
};

export type StudentWritingAssignmentDisplayStatus =
  | "not_started"
  | "in_progress"
  | "submitted"
  | "completed"
  | "overdue";

/**
 * The official Assignment Group title, if it has already been persisted.
 * Both the teacher and the student list read the same saved value.
 */
export function writingAssignmentGroupTitle(
  assignment: Pick<WritingAssignmentSummary | StudentWritingAssignmentSummary, "group_title">
) {
  return assignment.group_title?.trim() || "";
}

export function studentWritingAssignmentTitle(
  assignment: Pick<
    StudentWritingAssignmentSummary,
    "display_name" | "group_title" | "question_snapshot" | "title"
  >
) {
  return assignment.group_title?.trim()
    || writingAssignmentQuestionDisplayTitle(assignment);
}

/**
 * Per-question title used inside assignment detail, practice, submission and
 * review pages. The Assignment Group title never replaces the question's own
 * number and subtitle there, and the historical snapshot is never rendered in
 * place of a current logical title: rows without a resolved display name show
 * the neutral unassigned label instead.
 */
export function writingAssignmentQuestionDisplayTitle(
  assignment: Pick<
    StudentWritingAssignmentSummary,
    "display_name" | "question_snapshot" | "title"
  >
) {
  return assignment.display_name?.trim()
    || assignment.title?.trim()
    || "未命名作业";
}

/**
 * Parses the auto-title sequence a persisted title occupies for one base auto
 * title: the bare base title is sequence 1 and `base (n)` is sequence n.
 * Anything else (teacher-written variants, `(0)`, `(1)`, text after the
 * parenthesis) is not an auto number and returns null.
 */
export function writingAssignmentAutoTitleSequence(
  title: string,
  baseTitle: string
): number | null {
  const normalizedTitle = normalizeAssignmentText(title);
  const normalizedBase = normalizeAssignmentText(baseTitle);
  if (!normalizedBase || normalizedTitle.length < normalizedBase.length) return null;
  if (normalizedTitle.slice(0, normalizedBase.length) !== normalizedBase) return null;
  if (normalizedTitle === normalizedBase) return 1;
  const match = /^ \((\d+)\)$/.exec(normalizedTitle.slice(normalizedBase.length));
  if (!match) return null;
  const sequence = Number(match[1]);
  return Number.isInteger(sequence) && sequence >= 2 ? sequence : null;
}

/**
 * The candidate auto title shown before saving: the base title when no visible
 * group uses it, otherwise the smallest free `(n)` suffix. The RPC recomputes
 * this authoritatively inside the create transaction, so this helper only
 * drives the form's live preview.
 */
export function nextWritingAssignmentAutoTitle(
  baseTitle: string,
  existingTitles: ReadonlyArray<string | null | undefined>
): string {
  const base = normalizeAssignmentText(baseTitle);
  if (!base) return "";
  const used = new Set<number>();
  for (const value of existingTitles) {
    if (typeof value !== "string") continue;
    const sequence = writingAssignmentAutoTitleSequence(value, base);
    if (sequence !== null) used.add(sequence);
  }
  if (!used.has(1)) return base;
  let next = 2;
  while (used.has(next)) next += 1;
  return `${base} (${next})`;
}

/**
 * One shared card action rule for a withdrawn-capable Writing Assignment card.
 * A legacy single assignment and a new Assignment Group pass the same
 * lifecycle status + has-attempts aggregate, so both render the same buttons
 * for the same business state.
 */
export function teacherWritingAssignmentCardActions(input: {
  status: WritingAssignmentLifecycleStatus;
  hasAttempts: boolean;
}) {
  if (input.status === "withdrawn") {
    return {
      canWithdraw: false,
      canEdit: true,
      canReactivate: true,
      canSoftDelete: true
    };
  }
  return {
    canWithdraw: !input.hasAttempts,
    canEdit: false,
    canReactivate: false,
    canSoftDelete: false
  };
}

/**
 * One shared task-type badge rule for both ends. Every contained task type is
 * its own badge, and only counts above one get an `×N` suffix. Mixed groups
 * therefore render independent badges (`Write an Email` and
 * `Academic Discussion`, or `Complete the Words` and `Read in Daily Life`)
 * instead of one concatenated label.
 */
export function writingAssignmentCategoryManifest(
  snapshot: unknown
): CategoryAssignmentManifest | null {
  return categoryAssignmentManifestFromSnapshot(snapshot);
}

export function writingAssignmentTaskTypeBadges(
  taskTypes: ReadonlyArray<AssignmentItemType>
): string[] {
  return (Array.from(new Set(taskTypes)) as AssignmentItemType[]).flatMap((taskType) => {
    if (!isAssignmentItemType(taskType)) return [];
    const count = taskTypes.filter((value) => value === taskType).length;
    const label = assignmentItemTypeLabel(taskType);
    return [count > 1 ? `${label} ×${count}` : label];
  });
}

/**
 * Card badge rule for real Assignment rows. Normal types keep their historical
 * `×篇数` suffix; a category Assignment shows the frozen manifest's total
 * question count (`BAS Grammar Category ×15`) instead of its internal category
 * detail, which belongs to the detail page only.
 */
export function writingAssignmentCardTaskTypeBadges(
  assignments: ReadonlyArray<{
    task_type: AssignmentItemType;
    category_total_questions?: number | null;
  }>
): string[] {
  const taskTypes = assignments.map((assignment) => assignment.task_type);
  return (Array.from(new Set(taskTypes)) as AssignmentItemType[]).flatMap((taskType) => {
    if (!isAssignmentItemType(taskType)) return [];
    const items = assignments.filter((assignment) => assignment.task_type === taskType);
    const label = assignmentItemTypeLabel(taskType);
    if (isCategoryAssignmentItemType(taskType)) {
      const total = items.reduce((sum, item) => {
        const value = Number(item.category_total_questions);
        return sum + (Number.isFinite(value) && value > 0 ? value : 0);
      }, 0);
      return [total > 0 ? `${label} ×${total}` : label];
    }
    return [items.length > 1 ? `${label} ×${items.length}` : label];
  });
}

export function collectWritingAssignmentRecipients<
  T extends { recipients?: WritingAssignmentRecipient[] }
>(assignments: ReadonlyArray<T>): WritingAssignmentRecipient[] {
  const recipients = new Map<string, WritingAssignmentRecipient>();
  for (const assignment of assignments) {
    for (const recipient of assignment.recipients ?? []) {
      if (!recipients.has(recipient.student_id)) {
        recipients.set(recipient.student_id, recipient);
      }
    }
  }
  return Array.from(recipients.values());
}

export function filterWritingAssignmentsByStudent<
  T extends { recipients?: WritingAssignmentRecipient[] }
>(assignments: ReadonlyArray<T>, studentId: string): T[] {
  const normalized = studentId.trim();
  if (!normalized) return Array.from(assignments);
  return assignments.filter((assignment) =>
    (assignment.recipients ?? []).some(
      (recipient) => recipient.student_id === normalized
    )
  );
}

const ASSIGNMENT_CALENDAR_TIME_ZONE = "Asia/Shanghai";

export function isAssignmentMonthKey(value: string) {
  if (!/^\d{4}-\d{2}$/.test(value)) return false;
  const month = Number(value.slice(5, 7));
  return month >= 1 && month <= 12;
}

export function isAssignmentDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day;
}

export function assignmentMonthKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    month: "2-digit",
    timeZone: ASSIGNMENT_CALENDAR_TIME_ZONE,
    year: "numeric"
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}`;
}

export function assignmentDateKey(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone: ASSIGNMENT_CALENDAR_TIME_ZONE,
    year: "numeric"
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function assignmentDateRange(dateKey: string) {
  if (!isAssignmentDateKey(dateKey)) return null;
  return {
    endExclusive: `${shiftAssignmentDateKey(dateKey, 1)}T00:00:00+08:00`,
    startInclusive: `${dateKey}T00:00:00+08:00`
  };
}

export function assignmentMonthRange(monthKey: string) {
  if (!isAssignmentMonthKey(monthKey)) return null;
  const [year, month] = monthKey.split("-").map(Number);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return {
    endExclusive: `${nextYear}-${String(nextMonth).padStart(2, "0")}-01T00:00:00+08:00`,
    startInclusive: `${monthKey}-01T00:00:00+08:00`
  };
}

export function formatAssignmentMonth(monthKey: string) {
  if (!isAssignmentMonthKey(monthKey)) return monthKey;
  return `${monthKey.slice(0, 4)}年${Number(monthKey.slice(5, 7))}月`;
}

export function formatAssignmentDate(dateKey: string) {
  if (!isAssignmentDateKey(dateKey)) return dateKey;
  const [year, month, day] = dateKey.split("-").map(Number);
  return `${year}年${month}月${day}日`;
}

function shiftAssignmentDateKey(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

/**
 * Default Assignment Group title:
 * `学生姓名 写作 YYYY-MM-DD` (阅读 for Reading Assignments) for one recipient
 * and `第一位学生等 写作 YYYY-MM-DD` for several. The date reuses the shared
 * assignment date rule (Asia/Shanghai) so the title can never drift a day away
 * from the date the list shows for the same timestamp. The subject keeps the
 * same-day `(2)`, `(3)` sequence scoped to one subject: a 写作 title never
 * occupies a 阅读 sequence.
 */
export function defaultWritingAssignmentTitle(input: {
  assignedAt: Date | string;
  firstStudentName: string;
  studentCount: number;
  subject?: AssignmentSubject;
}) {
  const date = input.assignedAt instanceof Date
    ? input.assignedAt
    : new Date(input.assignedAt);
  if (Number.isNaN(date.getTime())) throw new Error("作业布置日期无效。");
  const dateKey = assignmentDateKey(date);
  if (!dateKey) throw new Error("作业布置日期无效。");
  const studentName = normalizeAssignmentText(input.firstStudentName);
  if (!studentName) throw new Error("请选择学生后再确认作业标题。");
  const subjectLabel = assignmentSubjectLabel(input.subject ?? "writing");
  return `${studentName}${input.studentCount > 1 ? "等" : ""} ${subjectLabel} ${dateKey}`;
}

export type StudentWritingAssignmentListEntry =
  | {
      kind: "assignment";
      assignment: StudentWritingAssignmentSummary;
    }
  | {
      kind: "collection";
      collection_id: string;
      title: string;
      assignments: StudentWritingAssignmentSummary[];
    };

export type TeacherWritingAssignmentListEntry =
  | {
      kind: "assignment";
      assignment: WritingAssignmentSummary;
    }
  | {
      kind: "collection";
      collection_id: string;
      title: string;
      recipients: WritingAssignmentRecipient[];
      assignments: WritingAssignmentSummary[];
      assigned_count: number;
      completed_count: number;
      created_at: string;
      has_overdue_students: boolean;
      pending_review_count: number;
      published_count: number;
      total_count: number;
    };

export type WritingAssignmentCollectionDetail = {
  collection_id: string;
  /** Persisted Assignment Group title; empty for historical groups. */
  title: string;
  assignments: Array<WritingAssignmentDetail & {
    group_position: number;
  }>;
  assigned_count: number;
  completed_count: number;
  created_at: string;
  pending_review_count: number;
  published_count: number;
  total_count: number;
  /** 作业总览 table built from the same per-item completion rows. */
  overview: AssignmentOverview;
};

export type WritingAssignmentDetail = Omit<
  WritingAssignmentSummary,
  | "has_overdue_students"
  | "single_student_latest_submitted_attempt_id"
  | "single_student_latest_review_status"
> & {
  has_submitted_attempts: boolean;
  updated_at: string;
  students: WritingAssignmentStudentDetail[];
  /**
   * Stable catalog identity for 题库 items (the practice item id for WE / AD;
   * the same stable id the Assignment picker selects). The stored
   * `question_id` keeps its historical per-item-type contract.
   */
  catalog_item_id?: string;
};

/**
 * The one group-level Assignment status shared by the teacher and the student
 * UI. A group is only ever 未完成 / 进行中 / 已完成, decided by the exact
 * completed / total counts; `withdrawn` stays a lifecycle badge of the same
 * shape, never a group progress state.
 */
export type AssignmentGroupStatus = "not_started" | "in_progress" | "completed";
export type AssignmentGroupBadgeState = AssignmentGroupStatus | "withdrawn";
export type AssignmentGroupProgress = {
  completedCount: number;
  totalCount: number;
  status: AssignmentGroupStatus;
  badge: AssignmentGroupBadgeState;
  label: string;
  badgeClass: string;
  progressText: string;
};

export const CUSTOM_EMAIL_CLOSING_INSTRUCTION =
  "Write as much as you can and in complete sentences.";
export const EMAIL_REQUIREMENTS_VALIDATION_MESSAGE = "请输入 3 个邮件要点";

const EMAIL_GRAPHIC_BULLETS = "•●▪◦○■□◆◇►▶▸▹➢➤✓✔✦✧★☆";
const EMAIL_REQUIREMENT_MARKER_PATTERN = new RegExp(
  `^(?:[${EMAIL_GRAPHIC_BULLETS}]|[-–—]|\\d+\\s*[.):]|\\(\\d+\\))\\s*`
);

export type ParsedCustomEmailPrompt = {
  recipient: string;
  requirements: string[];
  scenario: string;
  taskInstruction: string;
};

const COMMON_MALE_NAMES = new Set([
  "alexander", "andrew", "anthony", "benjamin", "charles", "daniel", "david",
  "edward", "ethan", "henry", "jack", "james", "john", "joseph", "liam",
  "lucas", "matthew", "michael", "noah", "oliver", "paul", "peter", "robert",
  "samuel", "thomas", "william"
]);
const COMMON_FEMALE_NAMES = new Set([
  "alice", "amelia", "anna", "ava", "charlotte", "claire", "elizabeth", "ella",
  "emily", "emma", "grace", "hannah", "isabella", "jennifer", "jessica", "kelly",
  "lily", "mia", "natalie", "olivia", "rachel", "sarah", "sophia", "victoria"
]);

const EMAIL_FIELDS = [
  "question_id",
  "set_id",
  "set_title",
  "year_month",
  "source_labels",
  "scenario",
  "task_instruction",
  "requirement_1",
  "requirement_2",
  "requirement_3",
  "closing_instruction",
  "recipient",
  "subject"
] as const;

const ACADEMIC_DISCUSSION_FIELDS = [
  "question_id",
  "set_id",
  "set_title",
  "year_month",
  "source_labels",
  "professor_name",
  "professor_prompt",
  "student_1_name",
  "student_1_response",
  "student_2_name",
  "student_2_response"
] as const;

export function isWritingAssignmentQuestionSource(
  value: unknown
): value is WritingAssignmentQuestionSource {
  return value === "question_bank" || value === "custom";
}

export function toggleWritingAssignmentQuestionSelection<T extends { question_id: string }>(
  current: ReadonlyMap<string, T>,
  question: T
) {
  const next = new Map(current);
  if (next.has(question.question_id)) next.delete(question.question_id);
  else next.set(question.question_id, question);
  return next;
}

export function resolveWritingAssignmentQuestionIsolation(input: {
  questionSource: WritingAssignmentQuestionSource;
  questionId: string | null;
  resolvedHistoricalPracticeItemId: string | null;
  resolvedPublicPracticeItemId: string | null;
}): WritingAssignmentPracticeResolution {
  if (input.questionSource === "custom") {
    return {
      questionSource: "custom",
      rawQuestionId: null,
      historicalPracticeItemId: null,
      publicPracticeItemId: null,
      publicMappingAvailable: false
    };
  }
  return {
    questionSource: "question_bank",
    rawQuestionId: input.questionId,
    historicalPracticeItemId: input.resolvedHistoricalPracticeItemId,
    publicPracticeItemId: input.resolvedPublicPracticeItemId,
    publicMappingAvailable: Boolean(input.resolvedPublicPracticeItemId)
  };
}

export function isWritingAssignmentLifecycleStatus(
  value: unknown
): value is WritingAssignmentLifecycleStatus {
  return value === "active" || value === "withdrawn";
}

export function isWritingQuestionSnapshot(
  taskType: WritingTaskType,
  value: unknown
): value is WritingQuestion {
  if (!isRecord(value)) return false;
  const fields = taskType === "email"
    ? EMAIL_FIELDS
    : ACADEMIC_DISCUSSION_FIELDS;
  const hasRequiredFields = fields.every(
    (field) => typeof value[field] === "string" && value[field].trim().length > 0
  );
  if (!hasRequiredFields || taskType === "email") return hasRequiredFields;
  return (value.professor_avatar_type === undefined || isProfessorAvatarType(value.professor_avatar_type))
    && (value.student_1_avatar_type === undefined || isStudentAvatarType(value.student_1_avatar_type))
    && (value.student_2_avatar_type === undefined || isStudentAvatarType(value.student_2_avatar_type));
}

export function buildCustomWritingQuestionSnapshot(input: {
  taskType: WritingTaskType;
  fields: Record<string, unknown>;
  id?: string;
  now?: Date;
}): WritingQuestion {
  const id = input.id ?? crypto.randomUUID();
  const now = input.now ?? new Date();
  const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const questionId = `custom:${id}`;
  const title = requiredNormalizedText(input.fields.title, "请填写作业标题。");
  const metadata = {
    question_id: questionId,
    set_id: questionId,
    set_title: title,
    year_month: yearMonth,
    source_labels: "custom"
  };

  if (input.taskType === "email") {
    const recipient = requiredNormalizedText(input.fields.recipient, "请填写 To。");
    const parsedEmail = input.fields.parsed_email === true;
    const requirements = parsedEmail
      ? ([1, 2, 3].map((index) => requiredPreservedText(
          input.fields[`requirement_${index}`],
          EMAIL_REQUIREMENTS_VALIDATION_MESSAGE
        )) as [string, string, string])
      : parseEmailRequirements(
          typeof input.fields.requirements === "string"
            ? input.fields.requirements
            : [
                input.fields.requirement_1,
                input.fields.requirement_2,
                input.fields.requirement_3
              ].filter((value): value is string => typeof value === "string").join("\n")
        );
    return {
      ...metadata,
      scenario: parsedEmail
        ? requiredPreservedText(input.fields.scenario, "请填写 Scenario。")
        : requiredNormalizedText(input.fields.scenario, "请填写 Scenario。"),
      task_instruction: typeof input.fields.task_instruction === "string"
        ? requiredPreservedText(input.fields.task_instruction, "请粘贴完整邮件题目。")
        : buildCustomEmailTaskInstruction(recipient),
      requirement_1: requirements[0],
      requirement_2: requirements[1],
      requirement_3: requirements[2],
      closing_instruction: CUSTOM_EMAIL_CLOSING_INSTRUCTION,
      recipient,
      subject: requiredNormalizedText(input.fields.subject, "请填写邮件主题。")
    } satisfies EmailQuestion;
  }

  const professorName = requiredNormalizedText(input.fields.professor_name, "请填写 Professor Name。");
  const student1Name = requiredNormalizedText(input.fields.student_1_name, "请填写 Student 1 Name。");
  const student2Name = requiredNormalizedText(input.fields.student_2_name, "请填写 Student 2 Name。");
  return {
    ...metadata,
    professor_name: professorName,
    professor_prompt: requiredNormalizedText(input.fields.professor_prompt, "请填写 Professor Prompt。"),
    student_1_name: student1Name,
    student_1_response: requiredNormalizedText(
      input.fields.student_1_response,
      "请填写 Student 1 Response。"
    ),
    student_2_name: student2Name,
    student_2_response: requiredNormalizedText(
      input.fields.student_2_response,
      "请填写 Student 2 Response。"
    ),
    professor_avatar_type: isProfessorAvatarType(input.fields.professor_avatar_type)
      ? input.fields.professor_avatar_type
      : suggestAcademicDiscussionAvatarType(professorName, "professor", "male_professor"),
    student_1_avatar_type: isStudentAvatarType(input.fields.student_1_avatar_type)
      ? input.fields.student_1_avatar_type
      : suggestAcademicDiscussionAvatarType(student1Name, "student", "male_student"),
    student_2_avatar_type: isStudentAvatarType(input.fields.student_2_avatar_type)
      ? input.fields.student_2_avatar_type
      : suggestAcademicDiscussionAvatarType(student2Name, "student", "female_student")
  } satisfies AcademicDiscussionQuestion;
}

export function calculateWritingAssignmentStudentStatus(input: {
  dueAt: string | null;
  firstSubmittedAt: string | null;
  now?: Date;
}): WritingAssignmentStudentStatus {
  if (input.firstSubmittedAt) {
    if (!input.dueAt) return "completed";
    return Date.parse(input.firstSubmittedAt) <= Date.parse(input.dueAt)
      ? "completed"
      : "late_completed";
  }
  if (input.dueAt && (input.now ?? new Date()).getTime() > Date.parse(input.dueAt)) {
    return "overdue";
  }
  return "pending";
}

export function earliestWritingAssignmentSubmission(
  submittedAtValues: Array<string | null | undefined>
) {
  return submittedAtValues
    .filter((value): value is string => Boolean(value) && !Number.isNaN(Date.parse(value!)))
    .sort((left, right) => Date.parse(left) - Date.parse(right))[0] ?? null;
}

export function writingAssignmentStatusLabel(status: WritingAssignmentStudentStatus) {
  return status === "completed"
    ? "已完成"
    : status === "late_completed"
      ? "已完成 · 逾期提交"
      : status === "overdue"
        ? "已逾期未完成"
        : "未完成";
}

/**
 * The one shared Assignment group progress model for both ends:
 *
 *   completedCount = 0                  -> 未完成
 *   0 < completedCount < totalCount     -> 进行中
 *   completedCount = totalCount         -> 已完成
 *
 * A withdrawn group keeps its lifecycle badge instead of a progress state.
 * The progress text is always `X / Y 已完成`; the removed group labels
 * (已提交 / 部分已提交 / 部分已完成 / 待批改 / 已发布) never come back.
 */
export function assignmentGroupProgress(input: {
  completedCount: number;
  totalCount: number;
  lifecycleStatus?: WritingAssignmentLifecycleStatus;
}): AssignmentGroupProgress {
  const completedCount = Math.max(0, Math.trunc(input.completedCount));
  const totalCount = Math.max(0, Math.trunc(input.totalCount));
  const withdrawn = input.lifecycleStatus === "withdrawn";
  const status: AssignmentGroupStatus = completedCount < 1
    ? "not_started"
    : completedCount >= totalCount
      ? "completed"
      : "in_progress";
  const badge: AssignmentGroupBadgeState = withdrawn ? "withdrawn" : status;
  return {
    badge,
    badgeClass: assignmentGroupStatusBadgeClass(badge),
    completedCount,
    label: assignmentGroupStatusLabel(badge),
    progressText: assignmentGroupProgressText(completedCount, totalCount),
    status,
    totalCount
  };
}

export function assignmentGroupStatusLabel(status: AssignmentGroupBadgeState) {
  return status === "completed"
    ? "已完成"
    : status === "in_progress"
      ? "进行中"
      : status === "withdrawn"
        ? "已撤回"
        : "未完成";
}

/** 未完成 keeps the historical 部分已提交 amber; 进行中 keeps the primary tone. */
export function assignmentGroupStatusBadgeClass(status: AssignmentGroupBadgeState) {
  if (status === "completed") return "bg-emerald-50 text-emerald-700";
  if (status === "withdrawn") return "bg-slate-100 text-slate-600";
  if (status === "in_progress") return "bg-student-primary-soft text-student-primary";
  return "bg-amber-50 text-amber-700";
}

/** The one shared progress text: `X / Y 已完成`, on both ends. */
export function assignmentGroupProgressText(completedCount: number, totalCount: number) {
  return `${Math.max(0, Math.trunc(completedCount))} / ${Math.max(0, Math.trunc(totalCount))} 已完成`;
}

/**
 * WE / AD are the only item types that enter the Writing Review / AI 批改 chain.
 * BAS and every Reading type are graded by their own student practice flow, so
 * the teacher side only ever 查看 their existing result.
 */
export function isWritingReviewItemType(itemType: AssignmentItemType) {
  return itemType === "email" || itemType === "academic_discussion";
}

export const WRITING_ASSIGNMENT_SCORE_MAX = 5;

export type WritingAssignmentStudentGradeDisplay =
  | { kind: "accuracy"; percent: number; ratio: number }
  | { kind: "score"; score: number; max: number }
  | { kind: "pending" }
  | { kind: "none" };

/**
 * One shared display rule for the teacher Assignment row's 正确率 / 得分:
 *
 *   BAS / CTW / RDL / RAP / Full Set -> stored correct / total as an integer %
 *   WE / AD                          -> published final teacher score / 5
 *
 * A submitted WE / AD item without a published valid score is 待评分. A
 * read-only item with no stored grading is `—` (never 0%). A real 0/10 grade is
 * valid and renders 0%.
 */
export function writingAssignmentStudentGradeDisplay(input: {
  taskType: AssignmentItemType;
  grade?: WritingAssignmentStudentGrade | null;
  publishedScore?: number | null;
  submitted?: boolean;
}): WritingAssignmentStudentGradeDisplay {
  if (isWritingReviewItemType(input.taskType)) {
    const score = input.publishedScore;
    if (
      typeof score === "number" &&
      Number.isFinite(score) &&
      score >= 0 &&
      score <= WRITING_ASSIGNMENT_SCORE_MAX
    ) {
      return { kind: "score", max: WRITING_ASSIGNMENT_SCORE_MAX, score };
    }
    return input.submitted ? { kind: "pending" } : { kind: "none" };
  }
  const grade = input.grade;
  const correct = grade && typeof grade.correct === "number"
    ? grade.correct
    : Number.NaN;
  const total = grade && typeof grade.total === "number"
    ? grade.total
    : Number.NaN;
  if (
    !Number.isFinite(correct) ||
    !Number.isFinite(total) ||
    total <= 0 ||
    correct < 0
  ) {
    return { kind: "none" };
  }
  const ratio = Math.min(correct, total) / total;
  return {
    kind: "accuracy",
    percent: Math.min(100, Math.max(0, Math.round(ratio * 100))),
    ratio
  };
}

export function writingAssignmentStudentGradeLabel(
  display: WritingAssignmentStudentGradeDisplay
) {
  if (display.kind === "accuracy") return `${display.percent}%`;
  if (display.kind === "score") return `${display.score}/${display.max}`;
  if (display.kind === "pending") return "待评分";
  return "—";
}

/**
 * Mixed item types sort by the same 0..1 ratio internally. A missing grade is
 * always null so the caller can keep it after every graded row in both
 * directions.
 */
export function writingAssignmentStudentGradeSortValue(
  display: WritingAssignmentStudentGradeDisplay
) {
  if (display.kind === "accuracy") return display.ratio;
  if (display.kind === "score" && display.max > 0) return display.score / display.max;
  return null;
}

export type WritingAssignmentStudentSortKey = "item" | "due" | "status" | "grade";

export type WritingAssignmentStudentRowStatus =
  | "overdue"
  | "pending"
  | "in_progress"
  | "submitted"
  | "completed";

type WritingAssignmentStudentStatusSource = Pick<
  WritingAssignmentStudentDetail,
  | "completed"
  | "has_attempt"
  | "latest_review_status"
  | "latest_submitted_attempt_id"
  | "status"
>;

const WRITING_ASSIGNMENT_STUDENT_STATUS_RANK: Record<
  WritingAssignmentStudentRowStatus,
  number
> = {
  overdue: 0,
  pending: 1,
  in_progress: 2,
  submitted: 3,
  completed: 4
};

/**
 * The exact state shown by the row badge: 已逾期 / 等待（未开始）/ 进行中 /
 * 已提交，等待批改 / 已完成. `late_completed` intentionally shares the
 * submitted or completed state, because the badge does not render a separate
 * late state.
 */
export function writingAssignmentStudentRowStatus(
  progress: WritingAssignmentStudentStatusSource
): WritingAssignmentStudentRowStatus {
  const published = progress.latest_review_status === "published";
  if (progress.completed || published) return "completed";
  if (progress.latest_submitted_attempt_id) return "submitted";
  if (progress.has_attempt) return "in_progress";
  if (progress.status === "overdue") return "overdue";
  return "pending";
}

export function writingAssignmentStudentStatusSortRank(
  progress: WritingAssignmentStudentStatusSource
) {
  return WRITING_ASSIGNMENT_STUDENT_STATUS_RANK[
    writingAssignmentStudentRowStatus(progress)
  ];
}

type WritingAssignmentStudentSortRow = {
  assignment: {
    due_at?: string | null;
    task_type: AssignmentItemType;
  };
  originalIndex?: number;
  progress: WritingAssignmentStudentDetail;
};

export function writingAssignmentStudentSortValues(
  row: WritingAssignmentStudentSortRow,
  key: string
): ReadonlyArray<TableSortValue> {
  switch (key) {
    case "item":
      return [row.originalIndex ?? 0];
    case "due":
      return [sortableTimestamp(row.assignment.due_at)];
    case "status":
      return [writingAssignmentStudentStatusSortRank(row.progress)];
    case "grade":
      return [writingAssignmentStudentGradeSortValue(
        writingAssignmentStudentGradeDisplay({
          grade: row.progress.grade,
          publishedScore: row.progress.published_score,
          submitted: Boolean(row.progress.latest_submitted_attempt_id),
          taskType: row.assignment.task_type
        })
      )];
    default:
      return [null];
  }
}

/**
 * One stable sort for every sortable student-detail column. The visible 第 N
 * 篇 number is carried separately by `originalIndex`, so sorting never
 * renumbers the original Assignment order.
 */
export function sortWritingAssignmentStudentRows<
  T extends WritingAssignmentStudentSortRow
>(
  rows: ReadonlyArray<T>,
  sort: TableSortState
): T[] {
  return sortTableRows(rows, sort, (row, key) =>
    writingAssignmentStudentSortValues(row, key)
  );
}

/** Stable grade sort for one student's Assignment rows; missing grades stay last. */
export function sortWritingAssignmentStudentGradeRows<
  T extends {
    assignment: { task_type: AssignmentItemType };
    progress: WritingAssignmentStudentDetail;
  }
>(
  rows: ReadonlyArray<T>,
  direction: "asc" | "desc"
): T[] {
  return sortWritingAssignmentStudentRows(rows, { direction, key: "grade" });
}

/**
 * Item types whose Assignment display title is resolved from the current
 * logical question / practice item instead of the stored snapshot: WE / AD
 * resolve their question-bank items by raw question id, BAS by its raw source
 * set. Reading / Full Set keep their own persisted catalog titles.
 */
export function isAssignmentDisplayNameType(itemType: AssignmentItemType) {
  return (
    itemType === "email"
    || itemType === "academic_discussion"
    || itemType === "build_sentence"
  );
}

/**
 * One shared completion rule per Assignment item, used by every teacher
 * aggregate (list card, collection card, detail header):
 *
 *   WE / AD            -> completed only once the review is published
 *   BAS / Reading      -> completed by the student's own practice result
 *
 * A submitted-but-unpublished WE / AD item never counts as completed.
 */
export function isTeacherAssignmentStudentCompleted(input: {
  itemType: AssignmentItemType;
  publishedReview: boolean;
  hasResult: boolean;
}) {
  return isWritingReviewItemType(input.itemType)
    ? input.publishedReview
    : input.hasResult;
}

export function writingAssignmentWithdrawBlockedMessage(input: {
  hasAttempts: boolean;
  submittedCount: number;
}) {
  if (!input.hasAttempts) return null;
  return input.submittedCount > 0
    ? "已有学生提交，不能撤回"
    : "已有学生开始作答，不能撤回";
}

export function getWritingAssignmentReviewAction(input: {
  latestSubmittedAttemptId: string | null;
  latestReviewStatus: "reviewing" | "published" | null;
}) {
  if (!input.latestSubmittedAttemptId) return null;
  return {
    attemptId: input.latestSubmittedAttemptId,
    label: input.latestReviewStatus === "published"
      ? "查看批改"
      : input.latestReviewStatus === "reviewing"
        ? "继续批改"
        : "批改"
  };
}

export function isLaterWritingAssignmentSubmission(
  candidate: { attempt_id: string; submitted_at: string | null },
  current: { attempt_id: string; submitted_at: string | null }
) {
  const candidateTime = Date.parse(candidate.submitted_at ?? "");
  const currentTime = Date.parse(current.submitted_at ?? "");
  return candidateTime > currentTime ||
    (candidateTime === currentTime && candidate.attempt_id > current.attempt_id);
}

export function compareStudentWritingAssignments(
  left: Pick<StudentWritingAssignmentSummary, "assigned_at" | "created_at" | "student_status">,
  right: Pick<StudentWritingAssignmentSummary, "assigned_at" | "created_at" | "student_status">
) {
  const rank = (status: WritingAssignmentStudentStatus) =>
    status === "overdue" ? 0 : status === "pending" ? 1 : 2;
  return (
    rank(left.student_status) - rank(right.student_status) ||
    Date.parse(right.assigned_at || right.created_at) -
      Date.parse(left.assigned_at || left.created_at)
  );
}

export type StudentAssignmentDisplayStatusInput = Pick<
  StudentWritingAssignmentSummary,
  | "draft_attempt_id"
  | "due_at"
  | "latest_submitted_attempt_id"
  | "published_review_attempt_id"
> & {
  has_started_result?: boolean | null;
  latest_result_attempt_id?: string | null;
};

export function getStudentWritingAssignmentDisplayStatus(
  assignment: StudentAssignmentDisplayStatusInput,
  now = new Date()
): StudentWritingAssignmentDisplayStatus {
  if (assignment.published_review_attempt_id || assignment.latest_result_attempt_id) {
    return "completed";
  }
  if (assignment.latest_submitted_attempt_id) return "submitted";
  if (assignment.draft_attempt_id || assignment.has_started_result) return "in_progress";
  if (assignment.due_at && now.getTime() > Date.parse(assignment.due_at)) {
    return "overdue";
  }
  return "not_started";
}

/**
 * One shared student completion signal for every Assignment item type.
 *
 * WE / AD keep the historical completion rule (their review is published);
 * read-only items (BAS / CTW / RDL / RAP / Full Set) complete through their
 * own existing practice result and never enter the Writing Review chain.
 */
export function isStudentAssignmentItemCompleted(
  assignment: Pick<
    StudentWritingAssignmentSummary,
    "published_review_attempt_id" | "latest_result_attempt_id" | "task_type"
  >
) {
  return isWritingReviewItemType(assignment.task_type)
    ? Boolean(assignment.published_review_attempt_id)
    : Boolean(assignment.latest_result_attempt_id);
}

/**
 * Any attempt / draft exists for the item, whatever its type. Used for
 * "继续" display decisions only, never for completion.
 */
export function hasStudentAssignmentItemStarted(
  assignment: Pick<
    StudentWritingAssignmentSummary,
    "draft_attempt_id" | "has_started_result"
  >
) {
  return Boolean(assignment.draft_attempt_id || assignment.has_started_result);
}

/**
 * One shared Student Details progress model for a single item and for an
 * Assignment Group: a mixed group is only completed once every contained item
 * is completed, and a read-only item is completed by its own practice result.
 */
export function studentAssignmentItemProgress(
  assignments: ReadonlyArray<StudentWritingAssignmentSummary>
) {
  return {
    completedCount: assignments.filter(isStudentAssignmentItemCompleted).length,
    publishedCount: assignments.filter(
      (assignment) => assignment.published_review_attempt_id
    ).length,
    reviewBased: assignments.some((assignment) =>
      isWritingReviewItemType(assignment.task_type)
    ),
    submittedCount: assignments.filter(
      (assignment) => assignment.latest_submitted_attempt_id
    ).length,
    totalCount: assignments.length
  };
}

/**
 * The group-level student status: exactly 未完成 / 进行中 / 已完成, derived from
 * the same completed / total contract the teacher side uses. A single-item
 * Assignment is a group of one and follows the same rule.
 */
export function studentAssignmentGroupDisplayStatus(
  assignments: ReadonlyArray<StudentAssignmentDisplayStatusInput>
): AssignmentGroupStatus {
  const completedCount = assignments.filter(
    (assignment) => getStudentWritingAssignmentDisplayStatus(assignment) === "completed"
  ).length;
  return assignmentGroupProgress({
    completedCount,
    totalCount: assignments.length
  }).status;
}

export function studentWritingAssignmentDisplayStatusLabel(
  status: StudentWritingAssignmentDisplayStatus
) {
  return status === "not_started"
    ? "未开始"
    : status === "in_progress"
      ? "进行中"
      : status === "submitted"
        ? "已提交"
        : status === "completed"
          ? "已完成"
          : "已逾期";
}

/**
 * Item-level (never group-level) student status text. WE / AD keep the extra
 * "等待批改" hint until the review is published; BAS / Reading have no review
 * stage and stay plain 已提交 / 已完成.
 */
export function studentAssignmentItemStatusLabel(
  status: StudentWritingAssignmentDisplayStatus,
  taskType: AssignmentItemType
) {
  if (status === "submitted" && isWritingReviewItemType(taskType)) {
    return "已提交，等待批改";
  }
  return studentWritingAssignmentDisplayStatusLabel(status);
}

/** The group-level progress of one card / detail header (both ends). */
export function studentAssignmentGroupProgress(
  assignments: ReadonlyArray<StudentWritingAssignmentSummary>
) {
  const progress = studentAssignmentItemProgress(assignments);
  return {
    ...progress,
    group: assignmentGroupProgress({
      completedCount: progress.completedCount,
      totalCount: progress.totalCount
    })
  };
}

export function groupStudentWritingAssignments(
  assignments: StudentWritingAssignmentSummary[]
): StudentWritingAssignmentListEntry[] {
  const grouped = groupAssignmentsByCollection(assignments);
  const entries: StudentWritingAssignmentListEntry[] = [];
  for (const assignment of assignments) {
    if (!assignment.group_id) {
      entries.push({ kind: "assignment", assignment });
      continue;
    }
    const collection = grouped.get(assignment.group_id) ?? [];
    if (collection[0] !== assignment) continue;
    if (collection.length === 1) {
      entries.push({ kind: "assignment", assignment });
      continue;
    }
    entries.push({
      kind: "collection",
      collection_id: assignment.group_id,
      title: writingAssignmentGroupTitle(collection[0]),
      assignments: collection
    });
  }
  return entries;
}

export function groupTeacherWritingAssignments(
  assignments: WritingAssignmentSummary[]
): TeacherWritingAssignmentListEntry[] {
  const grouped = groupAssignmentsByCollection(assignments);
  const entries: TeacherWritingAssignmentListEntry[] = [];
  for (const assignment of assignments) {
    if (!assignment.group_id) {
      entries.push({ kind: "assignment", assignment });
      continue;
    }
    const collection = grouped.get(assignment.group_id) ?? [];
    if (collection[0] !== assignment) continue;
    if (collection.length === 1) {
      entries.push({ kind: "assignment", assignment });
      continue;
    }
    const assignedCount = Math.max(
      0,
      ...collection.map((item) => item.assigned_count)
    );
    const completedCount = collection.reduce(
      (count, item) => count + item.completed_count,
      0
    );
    const publishedCount = collection.reduce(
      (count, item) => count + item.published_count,
      0
    );
    entries.push({
      kind: "collection",
      collection_id: assignment.group_id,
      title: writingAssignmentGroupTitle(collection[0]),
      recipients: collectWritingAssignmentRecipients(collection),
      assignments: collection,
      assigned_count: assignedCount,
      completed_count: completedCount,
      created_at: collection.reduce(
        (latest, item) => Date.parse(item.created_at) > Date.parse(latest)
          ? item.created_at
          : latest,
        collection[0].created_at
      ),
      has_overdue_students: collection.some((item) => item.has_overdue_students),
      pending_review_count: Math.max(0, completedCount - publishedCount),
      published_count: publishedCount,
      total_count: collection.reduce(
        (count, item) => count + item.assigned_count,
        0
      )
    });
  }
  return entries;
}

export type WritingAssignmentStudentProgressGroup = {
  student_id: string;
  student_name: string;
  student_email: string;
  assignments: Array<{
    assignment: WritingAssignmentDetail;
    progress: WritingAssignmentStudentDetail;
  }>;
};

/**
 * The one shared student completion model for every teacher Assignment Detail:
 * each recipient is one completion card and every assignment is one table row,
 * regardless of how many questions or students the assignment carries. A
 * single-assignment detail passes one assignment and still yields the same
 * one-card-per-student / one-row-per-question structure.
 */
export function collectWritingAssignmentStudentProgress(
  assignments: WritingAssignmentDetail[]
): WritingAssignmentStudentProgressGroup[] {
  const students = new Map<string, {
    student_id: string;
    student_name: string;
    student_email: string;
  }>();
  for (const assignment of assignments) {
    for (const student of assignment.students) {
      if (students.has(student.student_id)) continue;
      students.set(student.student_id, {
        student_id: student.student_id,
        student_name: student.student_name,
        student_email: student.student_email
      });
    }
  }
  return Array.from(students.values()).map((student) => ({
    ...student,
    assignments: assignments.map((assignment) => ({
      assignment,
      progress: assignment.students.find(
        (candidate) => candidate.student_id === student.student_id
      ) ?? missingWritingAssignmentStudentProgress(student)
    }))
  }));
}

function missingWritingAssignmentStudentProgress(student: {
  student_id: string;
  student_name: string;
  student_email: string;
}): WritingAssignmentStudentDetail {
  return {
    ...student,
    assigned_at: "",
    first_submitted_at: null,
    grade: null,
    has_attempt: false,
    latest_submitted_attempt_id: null,
    latest_review_status: null,
    published_score: null,
    status: "pending"
  };
}

function groupAssignmentsByCollection<T extends {
  assignment_id: string;
  group_id: string | null;
  group_position: number | null;
}>(assignments: T[]) {
  const grouped = new Map<string, T[]>();
  for (const assignment of assignments) {
    if (!assignment.group_id) continue;
    grouped.set(assignment.group_id, [
      ...(grouped.get(assignment.group_id) ?? []),
      assignment
    ]);
  }
  for (const collection of Array.from(grouped.values())) {
    collection.sort((left, right) =>
      (left.group_position ?? Number.MAX_SAFE_INTEGER) -
        (right.group_position ?? Number.MAX_SAFE_INTEGER) ||
      left.assignment_id.localeCompare(right.assignment_id)
    );
  }
  return grouped;
}

export function writingAssignmentTitle(question: { set_title?: string | null }) {
  return question?.set_title?.trim() || "自定义题目";
}

export function normalizeAssignmentText(value: unknown) {
  if (typeof value !== "string") return "";
  return normalizeAssignmentCharacters(value)
    .replace(/\r\n?/g, "\n")
    .replace(/[\t\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function suggestAcademicDiscussionAvatarType(
  name: unknown,
  participantType: "professor",
  fallback?: AcademicDiscussionProfessorAvatarType
): AcademicDiscussionProfessorAvatarType;
export function suggestAcademicDiscussionAvatarType(
  name: unknown,
  participantType: "student",
  fallback?: AcademicDiscussionStudentAvatarType
): AcademicDiscussionStudentAvatarType;
export function suggestAcademicDiscussionAvatarType(
  name: unknown,
  participantType: "professor" | "student",
  fallback?: AcademicDiscussionProfessorAvatarType | AcademicDiscussionStudentAvatarType
) {
  const firstName = normalizeAssignmentText(name)
    .replace(/^(?:professor|prof\.?|doctor|dr\.?)\s+/i, "")
    .split(/[^A-Za-z]+/)[0]
    .toLowerCase();
  const gender = COMMON_FEMALE_NAMES.has(firstName)
    ? "female"
    : COMMON_MALE_NAMES.has(firstName)
      ? "male"
      : null;
  if (participantType === "professor") {
    return gender === "female"
      ? "female_professor"
      : gender === "male"
        ? "male_professor"
        : isProfessorAvatarType(fallback) ? fallback : "male_professor";
  }
  return gender === "female"
    ? "female_student"
    : gender === "male"
      ? "male_student"
      : isStudentAvatarType(fallback) ? fallback : "male_student";
}

export function parseEmailRequirements(value: unknown): [string, string, string] {
  if (typeof value !== "string") throw new Error(EMAIL_REQUIREMENTS_VALIDATION_MESSAGE);
  const items = parseEmailRequirementItems(value);
  if (items.length !== 3) throw new Error(EMAIL_REQUIREMENTS_VALIDATION_MESSAGE);
  return [items[0], items[1], items[2]];
}

function parseEmailRequirementItems(value: string) {
  const source = value.replace(/\r\n?/g, "\n").trim();
  const nonEmptyLines = source
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const hasMarkers = nonEmptyLines.some((line) => EMAIL_REQUIREMENT_MARKER_PATTERN.test(line));
  let items: string[];

  if (hasMarkers) {
    items = [];
    let current = "";
    for (const line of nonEmptyLines) {
      const marked = EMAIL_REQUIREMENT_MARKER_PATTERN.test(line);
      const content = normalizeAssignmentText(
        line.replace(EMAIL_REQUIREMENT_MARKER_PATTERN, "")
      );
      if (!content) continue;
      if (marked) {
        if (current) items.push(current);
        current = content;
      } else if (current) {
        current = normalizeAssignmentText(`${current} ${content}`);
      } else {
        current = content;
      }
    }
    if (current) items.push(current);
  } else {
    const blocks = source
      .split(/\n\s*\n+/)
      .map(normalizeAssignmentText)
      .filter(Boolean);
    items = blocks.length === 3
      ? blocks
      : nonEmptyLines.map(normalizeAssignmentText).filter(Boolean);
  }

  return items;
}

export function normalizeEmailRequirementsInput(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    return parseEmailRequirements(value).join("\n");
  } catch {
    return normalizeAssignmentCharacters(value)
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => normalizeAssignmentText(line))
      .filter(Boolean)
      .join("\n");
  }
}

export function parseCustomEmailPrompt(value: unknown): ParsedCustomEmailPrompt {
  const empty = { recipient: "", requirements: [], scenario: "", taskInstruction: "" };
  if (typeof value !== "string") return empty;
  const source = cleanCustomEmailPromptText(value);
  if (!source) return empty;

  const recipientInstruction = /\bwrite\s+an?\s+e-?mail\s+to\s*:?\s*/i.exec(source);
  if (recipientInstruction?.index === undefined) return empty;
  const requirementInstruction = /\bin\s+(?:your|the)\s+e-?mail\s*,?\s*(?:please\s+)?do\s+the\s+following\s*[:.]?/i.exec(
    source.slice(recipientInstruction.index + recipientInstruction[0].length)
  );
  if (requirementInstruction?.index === undefined) return empty;

  const recipientStart = recipientInstruction.index + recipientInstruction[0].length;
  const requirementInstructionStart = recipientStart + requirementInstruction.index;
  const requirementInstructionEnd = requirementInstructionStart + requirementInstruction[0].length;
  const recipient = normalizeAssignmentText(
    source
      .slice(recipientStart, requirementInstructionStart)
      .split("\n")
      .filter((line) => !/^\s*subject\s*:/i.test(line))
      .join(" ")
      .replace(/[\s,;:.–—-]+$/, "")
  );
  if (!recipient) return empty;

  const scenario = source
    .slice(0, recipientInstruction.index)
    .replace(/^[ \t]*•[ \t]*/gm, "")
    .trim();
  const requirementSource = source
    .slice(requirementInstructionEnd)
    .replace(
      /write\s+as\s+much\s+as\s+you\s+can\s+and\s+in\s+complete\s+sentences\s*\.?/gi,
      ""
    )
    .split("\n")
    .filter((line) => !/^\s*subject\s*:/i.test(line))
    .join("\n")
    .trim();
  const requirements = parseEmailRequirementItems(requirementSource);

  return {
    recipient,
    requirements,
    scenario,
    taskInstruction: source.slice(recipientInstruction.index, requirementInstructionEnd).trim()
  };
}

function cleanCustomEmailPromptText(value: string) {
  const graphicBullets = new RegExp(`^[ \\t]*[${EMAIL_GRAPHIC_BULLETS}]+[ \\t]*`, "gm");
  return normalizeAssignmentCharacters(value)
    .replace(/\r\n?/g, "\n")
    .replace(/^[ \t]*[\uE000-\uF8FF\uFFFD]+[ \t]*(?=\S)/gm, "• ")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[\uE000-\uF8FF\uFFFD]/g, "")
    .replace(graphicBullets, "• ")
    .trim();
}

function normalizeAssignmentCharacters(value: string) {
  return value
    .replace(/ﬁ/g, "fi")
    .replace(/ﬂ/g, "fl")
    .replace(/ﬀ/g, "ff")
    .replace(/ﬃ/g, "ffi")
    .replace(/ﬄ/g, "ffl")
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, " ")
    .replace(/\b([A-Za-z]*fi)\s+(cial|cient|ciency|ciencies)\b/gi, "$1$2")
    .replace(/\bfi\s+(nance|nances|nancial|nancially|nancing)\b/gi, "fi$1");
}

export function buildCustomEmailTaskInstruction(recipient: unknown) {
  const normalizedRecipient = requiredNormalizedText(recipient, "请填写收件人。");
  return `Write an email to ${normalizedRecipient}. In your email, do the following:`;
}

function requiredNormalizedText(value: unknown, message: string) {
  const normalized = normalizeAssignmentText(value);
  if (!normalized) throw new Error(message);
  return normalized;
}

function requiredPreservedText(value: unknown, message: string) {
  if (typeof value !== "string") throw new Error(message);
  const preserved = value.replace(/\r\n?/g, "\n").trim();
  if (!preserved) throw new Error(message);
  return preserved;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
