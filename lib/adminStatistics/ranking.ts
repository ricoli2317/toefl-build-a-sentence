import { toCount, toFiniteNumber } from "./format.ts";
import type {
  BasRankingItem,
  BasRankingSampleState
} from "./types.ts";
import type { BasCatalogItem } from "./catalog.ts";

export type GroupActivityRow = {
  item_id: string;
  practice_type?: string | null;
  group_attempt_count: number | string | null;
  complete_attempt_count?: number | string | null;
  participant_count: number | string | null;
  first_sample_students: number | string | null;
  first_valid_students: number | string | null;
  first_accuracy: number | string | null;
  accuracy_rank: number | string | null;
  total_count: number | string | null;
};

export function basRankingSampleState(input: {
  rank: number | null;
  practiceCount: number;
  firstValidStudents: number;
}): BasRankingSampleState {
  if (input.rank !== null) return "ranked";
  if (input.firstValidStudents > 0) return "insufficient";
  if (input.practiceCount > 0) return "no-scores";
  return "no-records";
}

export function mapBasRankingRow(
  row: GroupActivityRow,
  lookup: BasCatalogItem | undefined
): BasRankingItem {
  const practiceCount = toCount(row.group_attempt_count);
  const firstValidStudents = toCount(row.first_valid_students);
  const rankValue = toFiniteNumber(row.accuracy_rank);
  const rank = rankValue === null ? null : Math.max(1, Math.round(rankValue));
  const displayNumber = lookup?.displayNumber ?? null;
  const title = lookup?.title?.trim() || displayNumber || row.item_id;
  return {
    itemId: row.item_id,
    displayNumber,
    title,
    sourceSetId: lookup?.canonicalSetId ?? null,
    firstSeenDate: lookup?.firstSeenDate ?? null,
    rank,
    participantCount: toCount(row.participant_count),
    practiceCount,
    firstSampleStudents: toCount(row.first_sample_students),
    firstValidStudents,
    firstAccuracy: toFiniteNumber(row.first_accuracy),
    sampleState: basRankingSampleState({
      rank,
      practiceCount,
      firstValidStudents
    })
  };
}

export function pageSlice<T>(
  items: T[],
  page: number,
  pageSize: number
): { items: T[]; total: number; page: number; pageSize: number; hasMore: boolean } {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const safePage = Math.max(1, Math.floor(page));
  const total = items.length;
  const start = (safePage - 1) * safePageSize;
  return {
    items: items.slice(start, start + safePageSize),
    total,
    page: safePage,
    pageSize: safePageSize,
    hasMore: safePage * safePageSize < total
  };
}
