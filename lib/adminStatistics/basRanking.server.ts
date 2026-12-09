import type { SupabaseClient } from "@supabase/supabase-js";
import { searchBasCatalog } from "./catalog.ts";
import {
  loadBasCatalogContext,
  loadBasCatalogCore
} from "./basCatalog.server.ts";
import { toCount } from "./format.ts";
import { mapBasRankingRow, type GroupActivityRow } from "./ranking.ts";
import { normalizeSearchTerm, roundMilliseconds } from "./query.ts";
import type { BasRankingResponse, StatisticsRange } from "./types.ts";
import type { BasCatalog } from "./catalog.ts";

export const BAS_RANKING_PAGE_SIZE = 10;

/**
 * Uses the deployed Phase 1 difficulty RPC. The default home asks only for the
 * next ten ranked sets. Search resolves catalogue matches first, then requests
 * the same global ranking with an item-id filter; PostgreSQL still performs the
 * aggregation, ranking and pagination.
 */
export async function loadBasRanking(
  db: SupabaseClient,
  input: {
    range: StatisticsRange;
    search: string;
    page: number;
    pageSize?: number;
  }
): Promise<BasRankingResponse> {
  const totalStart = now();
  const search = normalizeSearchTerm(input.search);
  const pageSize = Math.min(
    Math.max(Math.round(input.pageSize ?? BAS_RANKING_PAGE_SIZE), BAS_RANKING_PAGE_SIZE),
    200
  );
  let metadataMs = 0;
  let rpcMs = 0;
  let rows: GroupActivityRow[];
  let catalogById: BasCatalog["byItemId"] | null = null;

  if (search) {
    const metadataStart = now();
    const context = await loadBasCatalogContext(db);
    const itemIds = searchBasCatalog(context.catalog.items, search).sort();
    catalogById = context.catalog.byItemId;
    metadataMs = roundMilliseconds(now() - metadataStart);
    if (itemIds.length === 0) {
      return {
        range: input.range,
        search,
        page: 1,
        pageSize,
        total: 0,
        hasMore: false,
        items: [],
        timing: {
          metadataMs,
          rpcMs: 0,
          totalMs: roundMilliseconds(now() - totalStart)
        }
      };
    }

    const rpcStart = now();
    rows = await loadGroupActivityRows(db, {
      range: input.range,
      page: input.page,
      itemIds,
      pageSize
    });
    rpcMs = roundMilliseconds(now() - rpcStart);
  } else {
    const rpcStart = now();
    const metadataStart = now();
    const rpcPromise = loadGroupActivityRows(db, {
      range: input.range,
      page: input.page,
      itemIds: null,
      pageSize
    }).then((loaded) => {
      rpcMs = roundMilliseconds(now() - rpcStart);
      return loaded;
    });
    const catalogPromise = loadBasCatalogCore(db).then((core) => {
      metadataMs = roundMilliseconds(now() - metadataStart);
      return core;
    });
    const [loadedRows, core] = await Promise.all([rpcPromise, catalogPromise]);
    rows = loadedRows;
    catalogById = core.catalog.byItemId;
  }

  const total = rows.length > 0 ? toCount(rows[0].total_count) : 0;
  const items = rows.map((row) =>
    mapBasRankingRow(row, catalogById?.get(row.item_id))
  );

  return {
    range: input.range,
    search,
    page: input.page,
    pageSize,
    total,
    hasMore: input.page * pageSize < total,
    items,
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
    range: StatisticsRange;
    page: number;
    itemIds: string[] | null;
    pageSize: number;
  }
): Promise<GroupActivityRow[]> {
  const { data, error } = await db.rpc("admin_stats_group_activity", {
    p_item_ids: input.itemIds,
    p_practice_types: ["build_sentence"],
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
