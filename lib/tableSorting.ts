export type TableSortDirection = "asc" | "desc";
export type TableSortState = {
  key: string;
  direction: TableSortDirection;
} | null;
export type TableSortValue = number | string | null;

const TABLE_SORT_COLLATOR = new Intl.Collator("zh-Hans-CN", {
  numeric: true,
  sensitivity: "base"
});

/**
 * One table can sort by one column only. A new column always starts ascending;
 * clicking the current column toggles its direction.
 */
export function nextTableSortState(
  current: TableSortState,
  key: string
): TableSortState {
  if (!current || current.key !== key) return { direction: "asc", key };
  return {
    direction: current.direction === "asc" ? "desc" : "asc",
    key
  };
}

/** Real timestamps sort correctly; missing or invalid values stay "no value". */
export function sortableTimestamp(value: string | null | undefined): number | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

/**
 * Completion progress uses completed / assigned, never the rounded display
 * percentage. A row with no assigned items has no progress value.
 */
export function sortableRatio(
  completed: number | null | undefined,
  assigned: number | null | undefined
): number | null {
  const completedCount = Number(completed);
  const assignedCount = Number(assigned);
  if (
    !Number.isFinite(completedCount) ||
    !Number.isFinite(assignedCount) ||
    assignedCount <= 0
  ) {
    return null;
  }
  return completedCount / assignedCount;
}

function compareTableSortValues(left: number | string, right: number | string) {
  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }
  return TABLE_SORT_COLLATOR.compare(String(left), String(right));
}

/**
 * Stable client-side table sort:
 * - does not mutate the source array;
 * - null values always stay after real values in both directions;
 * - equal rows keep their original relative order;
 * - columns can expose a primary value plus secondary tie-breakers.
 */
export function sortTableRows<T>(
  rows: ReadonlyArray<T>,
  sort: TableSortState,
  valuesFor: (row: T, key: string) => ReadonlyArray<TableSortValue>
): T[] {
  if (!sort) return rows.slice();
  return rows
    .map((row, index) => ({
      index,
      row,
      values: valuesFor(row, sort.key)
    }))
    .sort((left, right) => {
      const leftPrimary = left.values[0] ?? null;
      const rightPrimary = right.values[0] ?? null;
      // A missing primary value never falls through to a secondary value:
      // every ungraded row keeps its original relative order at the bottom.
      if (leftPrimary === null || rightPrimary === null) {
        if (leftPrimary === null && rightPrimary === null) {
          return left.index - right.index;
        }
        return leftPrimary === null ? 1 : -1;
      }
      const length = Math.max(left.values.length, right.values.length);
      for (let index = 0; index < length; index += 1) {
        const leftValue = left.values[index] ?? null;
        const rightValue = right.values[index] ?? null;
        if (leftValue === null && rightValue === null) continue;
        if (leftValue === null) return 1;
        if (rightValue === null) return -1;
        const compared = compareTableSortValues(leftValue, rightValue);
        if (compared !== 0) {
          return sort.direction === "asc" ? compared : -compared;
        }
      }
      return left.index - right.index;
    })
    .map((entry) => entry.row);
}
