import { redirect } from "next/navigation";

/**
 * Legacy BAS set detail URL. The canonical statistics page is the Phase 3
 * detail view; keep the old URL working as a lightweight redirect.
 */
export default function LegacyTeacherSetPage({ params }: { params: { setId: string } }) {
  redirect(`/teacher/sets/${encodeURIComponent(params.setId)}/statistics`);
}
