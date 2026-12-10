"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { TableSortDirection, TableSortState } from "@/lib/tableSorting";

/**
 * One shared sortable table header. The caller keeps its existing th spacing,
 * font size and weight; the sort button/icon styling is identical everywhere.
 */
export function SortableTableHeader({
  buttonClassName = "font-semibold",
  className = "",
  label,
  onSort,
  scope = "col",
  sort,
  sortKey
}: {
  buttonClassName?: string;
  className?: string;
  label: string;
  onSort: (key: string) => void;
  scope?: "col" | "row";
  sort: TableSortState;
  sortKey: string;
}) {
  const direction: TableSortDirection | null = sort?.key === sortKey
    ? sort.direction
    : null;
  const ariaSort: "none" | "ascending" | "descending" = direction === "asc"
    ? "ascending"
    : direction === "desc"
      ? "descending"
      : "none";
  const labelText = direction === "asc"
    ? `${label}：当前升序，点击改为降序`
    : direction === "desc"
      ? `${label}：当前降序，点击改为升序`
      : `按${label}升序排序`;

  return (
    <th
      aria-sort={ariaSort}
      className={className}
      data-sort-key={sortKey}
      scope={scope}
    >
      <button
        aria-label={labelText}
        className={`inline-flex items-center gap-1 text-student-muted transition hover:text-student-text ${buttonClassName}`.trim()}
        onClick={() => onSort(sortKey)}
        title={labelText}
        type="button"
      >
        {label}
        {direction === "asc" ? (
          <ArrowUp aria-hidden="true" size={13} />
        ) : direction === "desc" ? (
          <ArrowDown aria-hidden="true" size={13} />
        ) : (
          <ArrowUpDown aria-hidden="true" size={13} />
        )}
      </button>
    </th>
  );
}
