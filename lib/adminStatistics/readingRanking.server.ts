import type { SupabaseClient } from "@supabase/supabase-js";
import { toCount } from "./format.ts";
import { roundMilliseconds } from "./query.ts";
import { mapReadingFullSetRankingRow, mapReadingRankingRow } from "./reading.ts";
import {
  loadReadingCatalog,
  loadReadingFullSetCatalog
} from "./readingCatalog.server.ts";
import { readingItemIdsForDisplayNumber } from "./readingCatalog.ts";
import type { GroupActivityRow } from "./ranking.ts";
import type {
  ReadingFullSetRankingResponse,
  ReadingMaterialRankingResponse,
  ReadingMaterialTab
} from "./readingTypes.ts";
import type { StatisticsRange } from "./types.ts";

export const READING_RANKING_PAGE_SIZE = 10;

export async function loadReadingMaterialRanking(
  db: SupabaseClient,
  input: {
    tab: ReadingMaterialTab;
    range: StatisticsRange;
    search: string;
    page: number;
    pageSize?: number;
  }
): Promise<ReadingMaterialRankingResponse> {
  const totalStart = now();
  const pageSize = Math.min(
    Math.max(Math.round(input.pageSize ?? READING_RANKING_PAGE_SIZE), READING_RANKING_PAGE_SIZE),
    200
  );
  const search = input.search.trim();
  let metadataMs = 0;
  let rpcMs = 0;
  let rows: GroupActivityRow[] = [];

  if (search) {
    const metadataStart = now();
    const catalog = await loadReadingCatalog(db);
    const metadataMsValue = roundMilliseconds(now() - metadataStart);
    metadataMs = metadataMsValue;

    const displayNumberIds = readingItemIdsForDisplayNumber(
      catalog.byModule[input.tab],
      search
    );
    let itemIds = displayNumberIds;
    let searchRpcMs = 0;
    if (itemIds.length === 0) {
      const searchStart = now();
      const { data, error } = await db.rpc("admin_stats_reading_item_search", {
        p_practice_type: input.tab,
        p_search: search
      });
      if (error) throw new Error(`admin_stats_reading_item_search: ${error.message}`);
      itemIds = ((data ?? []) as Array<{ item_id: string }>)
        .map((row) => String(row.item_id));
      searchRpcMs = roundMilliseconds(now() - searchStart);
    }

    if (itemIds.length === 0) {
      return {
        kind: "material",
        range: input.range,
        tab: input.tab,
        search,
        page: 1,
        pageSize,
        total: 0,
        hasMore: false,
        items: [],
        timing: {
          metadataMs,
          rpcMs: searchRpcMs,
          totalMs: roundMilliseconds(now() - totalStart)
        }
      };
    }

    const rpcStart = now();
    rows = await loadGroupActivityRows(db, {
      tab: input.tab,
      range: input.range,
      itemIds,
      page: input.page,
      pageSize
    });
    rpcMs = searchRpcMs + roundMilliseconds(now() - rpcStart);

    return {
      kind: "material",
      range: input.range,
      tab: input.tab,
      search,
      page: Math.max(1, input.page),
      pageSize,
      total: rows.length > 0 ? toCount(rows[0].total_count) : 0,
      hasMore:
        rows.length > 0 &&
        Math.max(1, input.page) * pageSize < toCount(rows[0].total_count),
      items: rows.map((row) =>
        mapReadingRankingRow(row, input.tab, catalog.byItemId.get(row.item_id))
      ),
      timing: {
        metadataMs,
        rpcMs,
        totalMs: roundMilliseconds(now() - totalStart)
      }
    };
  }

  const rpcStart = now();
  const metadataStart = now();
  const rpcPromise = loadGroupActivityRows(db, {
    tab: input.tab,
    range: input.range,
    itemIds: null,
    page: input.page,
    pageSize
  }).then((loaded) => {
    rpcMs = roundMilliseconds(now() - rpcStart);
    return loaded;
  });
  const catalogPromise = loadReadingCatalog(db).then((catalog) => {
    metadataMs = roundMilliseconds(now() - metadataStart);
    return catalog;
  });
  const [loadedRows, catalog] = await Promise.all([rpcPromise, catalogPromise]);
  rows = loadedRows;

  const total = rows.length > 0 ? toCount(rows[0].total_count) : 0;
  return {
    kind: "material",
    range: input.range,
    tab: input.tab,
    search: "",
    page: Math.max(1, input.page),
    pageSize,
    total,
    hasMore: Math.max(1, input.page) * pageSize < total,
    items: rows.map((row) =>
      mapReadingRankingRow(row, input.tab, catalog.byItemId.get(row.item_id))
    ),
    timing: {
      metadataMs,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

export async function loadReadingFullSetRanking(
  db: SupabaseClient,
  input: {
    range: StatisticsRange;
    search: string;
    page: number;
    pageSize?: number;
  },
  preloadedFullSets?: Awaited<ReturnType<typeof loadReadingFullSetCatalog>>
): Promise<ReadingFullSetRankingResponse> {
  const totalStart = now();
  const pageSize = Math.min(
    Math.max(Math.round(input.pageSize ?? READING_RANKING_PAGE_SIZE), READING_RANKING_PAGE_SIZE),
    200
  );
  const search = input.search.trim();
  const metadataStart = now();
  const fullSets = preloadedFullSets ?? await loadReadingFullSetCatalog(db);
  const metadataMs = preloadedFullSets
    ? 0
    : roundMilliseconds(now() - metadataStart);
  if (fullSets.length === 0) {
    return {
      kind: "full-set",
      range: input.range,
      tab: "full-set",
      search,
      page: 1,
      pageSize,
      total: 0,
      hasMore: false,
      validFullSetCount: 0,
      items: [],
      timing: {
        metadataMs,
        rpcMs: 0,
        totalMs: roundMilliseconds(now() - totalStart)
      }
    };
  }

  const rpcStart = now();
  const { data, error } = await db.rpc("admin_stats_full_set_ranking", {
    p_full_set_ids: fullSets.map((item) => item.fullSetId),
    p_from: input.range.from,
    p_to: input.range.to,
    p_search: search || null,
    p_include_unranked: search.length > 0,
    p_page: Math.max(1, input.page),
    p_page_size: pageSize
  });
  if (error) throw new Error(`admin_stats_full_set_ranking: ${error.message}`);
  const rpcMs = roundMilliseconds(now() - rpcStart);
  const rows = (data ?? []) as Array<Parameters<typeof mapReadingFullSetRankingRow>[0]>;
  const lookupById = new Map(
    fullSets.map((item) => [
      item.fullSetId,
      {
        title: item.title,
        occurrenceDate: item.occurrenceDate,
        sourceLabel: item.sourceLabel
      }
    ])
  );
  const total = rows.length > 0 ? toCount(rows[0].total_count) : 0;

  return {
    kind: "full-set",
    range: input.range,
    tab: "full-set",
    search,
    page: Math.max(1, input.page),
    pageSize,
    total,
    hasMore: Math.max(1, input.page) * pageSize < total,
    validFullSetCount: fullSets.length,
    items: rows.map((row) =>
      mapReadingFullSetRankingRow(row, lookupById.get(row.full_set_id))
    ),
    timing: {
      metadataMs,
      rpcMs,
      totalMs: roundMilliseconds(now() - totalStart)
    }
  };
}

async function loadGroupActivityRows(
  db: SupabaseClient,
  input: {
    tab: ReadingMaterialTab;
    range: StatisticsRange;
    itemIds: string[] | null;
    page: number;
    pageSize: number;
  }
): Promise<GroupActivityRow[]> {
  const { data, error } = await db.rpc("admin_stats_group_activity", {
    p_item_ids: input.itemIds,
    p_practice_types: [input.tab],
    p_from: input.range.from,
    p_to: input.range.to,
    p_page: Math.max(1, input.page),
    p_page_size: input.pageSize
  });
  if (error) throw new Error(`admin_stats_group_activity: ${error.message}`);
  return (data ?? []) as GroupActivityRow[];
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
