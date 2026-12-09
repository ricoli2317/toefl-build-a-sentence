import { toCount } from "./format.ts";
import type { BasGrammarSpecialtySummary } from "./types.ts";

/**
 * Sums the Phase 1 BAS Grammar specialty practice/session rows for the grammar
 * panel. The category/question statistics themselves come from the Phase 2
 * read-only RPCs.
 */
export function summarizeBasGrammarSpecialty(rows: Array<{
  specialty_kind: string;
  practice_count: number | string | null;
  session_practice_count: number | string | null;
  legacy_practice_count: number | string | null;
  total_elapsed_seconds: number | string | null;
}>): BasGrammarSpecialtySummary {
  const summary: BasGrammarSpecialtySummary = {
    practiceCount: 0,
    sessionPracticeCount: 0,
    legacyPracticeCount: 0,
    elapsedSeconds: 0
  };
  for (const row of rows) {
    if (row.specialty_kind !== "bas_grammar") continue;
    summary.practiceCount += toCount(row.practice_count);
    summary.sessionPracticeCount += toCount(row.session_practice_count);
    summary.legacyPracticeCount += toCount(row.legacy_practice_count);
    summary.elapsedSeconds += toCount(row.total_elapsed_seconds);
  }
  return summary;
}
