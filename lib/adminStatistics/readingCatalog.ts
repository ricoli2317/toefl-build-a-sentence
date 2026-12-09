/**
 * Server-side Reading catalogue index for Admin statistics display and exact
 * display-number search.
 *
 * The Phase 1/4 ranking and search RPCs filter by logical item id. This module
 * only holds directory metadata (title, number, category, material type). It
 * never holds Reading material content and is never sent to the browser.
 */

import { readingCatalogDisplayNumbers } from "../reading/catalog.ts";
import type { ReadingMaterialTab } from "./readingTypes.ts";

export type ReadingCatalogItemSeed = {
  itemId: string;
  module: ReadingMaterialTab;
  title: string | null;
  firstSeenDate: string;
  firstSeenSourceLabel: string;
  firstSeenSourceOrder: number;
  catalogCategory: string | null;
  isActive: boolean;
  questionCount: number;
  scoredItemCount: number;
  materialType: string | null;
  materialInstruction: string | null;
};

export type ReadingCatalogItem = {
  itemId: string;
  module: ReadingMaterialTab;
  title: string;
  firstSeenDate: string;
  firstSeenSourceLabel: string;
  firstSeenSourceOrder: number;
  displayNumber: string;
  numberKeys: string[];
  category: string;
  isActive: boolean;
  questionCount: number;
  scoredItemCount: number;
  materialType: string | null;
  materialInstruction: string | null;
};

export type ReadingCatalog = {
  items: ReadingCatalogItem[];
  byItemId: Map<string, ReadingCatalogItem>;
  byModule: Record<ReadingMaterialTab, ReadingCatalogItem[]>;
};

export function buildReadingCatalog(seeds: ReadingCatalogItemSeed[]): ReadingCatalog {
  const numberByIdentity = new Map<string, string>();
  for (const readingModule of ["ctw", "rdl", "rap"] as const) {
    const moduleNumbers = readingCatalogDisplayNumbers(
      seeds
        .filter((seed) => seed.module === readingModule)
        .map((seed) => ({
          logical_item_id: seed.itemId,
          first_seen_date: seed.firstSeenDate,
          first_seen_source_label: seed.firstSeenSourceLabel,
          first_seen_source_order: seed.firstSeenSourceOrder
        }))
    );
    moduleNumbers.forEach((value, key) => numberByIdentity.set(key, value));
  }

  const items = seeds.map((seed): ReadingCatalogItem => {
    const displayNumber = numberByIdentity.get(seed.itemId) ?? "—";
    return {
      itemId: seed.itemId,
      module: seed.module,
      title: seed.title?.trim() || `题目${displayNumber}`,
      firstSeenDate: seed.firstSeenDate,
      firstSeenSourceLabel: seed.firstSeenSourceLabel,
      firstSeenSourceOrder: seed.firstSeenSourceOrder,
      displayNumber,
      numberKeys: buildDisplayNumberKeys(displayNumber),
      category: seed.catalogCategory?.trim() ?? "",
      isActive: seed.isActive,
      questionCount: seed.questionCount,
      scoredItemCount: seed.scoredItemCount,
      materialType: seed.materialType,
      materialInstruction: seed.materialInstruction
    };
  });

  items.sort((left, right) =>
    left.module.localeCompare(right.module) ||
    left.displayNumber.localeCompare(right.displayNumber, "en") ||
    left.itemId.localeCompare(right.itemId)
  );

  return {
    items,
    byItemId: new Map(items.map((item) => [item.itemId, item])),
    byModule: {
      ctw: items.filter((item) => item.module === "ctw"),
      rdl: items.filter((item) => item.module === "rdl"),
      rap: items.filter((item) => item.module === "rap")
    }
  };
}

/** Exact display-number lookup used before any content search RPC. */
export function readingItemIdsForDisplayNumber(
  items: ReadingCatalogItem[],
  query: string
): string[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized || !/^(\d{1,5}|\d{1,5}[a-z])$/.test(normalized)) return [];
  return items
    .filter((item) => item.numberKeys.includes(normalized))
    .map((item) => item.itemId);
}

function buildDisplayNumberKeys(value: string | null | undefined): string[] {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return [];
  const match = /^(\d+)([a-z]*)$/.exec(raw);
  if (!match) return [raw];
  const digits = match[1].replace(/^0+(?=\d)/, "");
  const trimmed = `${digits}${match[2]}`;
  return raw === trimmed ? [raw] : [raw, trimmed];
}
