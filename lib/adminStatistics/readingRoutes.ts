import { statisticsRangeSearchParams } from "./range.ts";
import type {
  ReadingCategoryDimension,
  ReadingMaterialTab,
  ReadingTab
} from "./readingTypes.ts";
import type { StatisticsRangeKind } from "./types.ts";

export const READING_STATISTICS_HOME_HREF = "/teacher/reading/statistics";
export const READING_CATEGORY_HREF = "/teacher/reading/statistics/categories";
export const READING_MATERIAL_DETAIL_HREF = "/teacher/reading/statistics/materials";
export const READING_FULL_SET_DETAIL_HREF = "/teacher/reading/statistics/full-sets";

type NavigationRange = {
  kind: StatisticsRangeKind;
  from?: string | null;
  to?: string | null;
};

export type ReadingHomeNavigation = {
  tab: ReadingTab;
  range?: NavigationRange;
  search?: string;
  pages?: number;
};

export type ReadingHomeReturnContext = {
  search: string;
  pages: number;
};

export type ReadingDetailNavigation = {
  tab: ReadingTab;
  range?: NavigationRange;
  source: "ranking" | "category";
  home?: ReadingHomeReturnContext;
  category?: string | null;
  dimension?: ReadingCategoryDimension | null;
  categoryPages?: number;
};

export type ReadingFullSetDetailNavigation = {
  range?: NavigationRange;
  home?: ReadingHomeReturnContext;
};

export function readingTabDimension(
  tab: ReadingTab,
  requested?: string | null
): ReadingCategoryDimension | null {
  if (tab === "full-set") return null;
  const normalized = String(requested ?? "").trim();
  if (tab === "ctw") return "theme";
  if (tab === "rdl") return "material_type";
  if (normalized === "theme") return "theme";
  return "question_category";
}

export function readingHomeHref(input: ReadingHomeNavigation): string {
  const params = new URLSearchParams();
  params.set("tab", input.tab);
  appendRange(params, input.range);
  appendSearchAndPages(params, input.search, input.pages);
  return `${READING_STATISTICS_HOME_HREF}?${params.toString()}`;
}

export function readingCategoryHref(input: {
  tab: ReadingTab;
  dimension: ReadingCategoryDimension;
  category: string;
  range?: NavigationRange;
  home?: ReadingHomeReturnContext;
  categoryPages?: number;
}): string {
  const params = new URLSearchParams();
  params.set("tab", input.tab);
  params.set("dimension", input.dimension);
  appendRange(params, input.range);
  appendSearchAndPages(params, input.home?.search, input.home?.pages);
  const categoryPages = clampPages(input.categoryPages);
  if (categoryPages > 1) params.set("categoryPages", String(categoryPages));
  return `${READING_CATEGORY_HREF}/${encodeURIComponent(input.category)}?${params.toString()}`;
}

export function readingMaterialDetailHref(
  itemId: string,
  input: ReadingDetailNavigation
): string {
  const params = detailParams(input);
  const query = params.toString();
  const base = `${READING_MATERIAL_DETAIL_HREF}/${encodeURIComponent(itemId)}`;
  return query ? `${base}?${query}` : base;
}

export function readingQuestionDetailHref(
  itemId: string,
  questionId: string,
  input: ReadingDetailNavigation
): string {
  const params = detailParams(input);
  const query = params.toString();
  const base = `${READING_MATERIAL_DETAIL_HREF}/${encodeURIComponent(itemId)}/questions/${encodeURIComponent(questionId)}`;
  return query ? `${base}?${query}` : base;
}

export function readingFullSetDetailHref(
  fullSetId: string,
  input?: ReadingFullSetDetailNavigation
): string {
  const params = new URLSearchParams();
  params.set("tab", "full-set");
  appendRange(params, input?.range);
  appendSearchAndPages(params, input?.home?.search, input?.home?.pages);
  const query = params.toString();
  const base = `${READING_FULL_SET_DETAIL_HREF}/${encodeURIComponent(fullSetId)}`;
  return query ? `${base}?${query}` : base;
}

export function readingRankingApiPath(input: {
  tab: ReadingTab;
  range: NavigationRange;
  search: string;
  page: number;
  pageSize?: number;
}): string {
  const params = new URLSearchParams();
  params.set("tab", input.tab);
  appendRange(params, input.range);
  if (input.search.trim()) params.set("search", input.search.trim());
  params.set("page", String(Math.max(1, input.page)));
  if (input.pageSize) params.set("pageSize", String(input.pageSize));
  return `/api/admin/statistics/reading/ranking?${params.toString()}`;
}

export function readingAnalysisApiPath(input: {
  tab: ReadingTab;
  dimension: ReadingCategoryDimension | null;
  range: NavigationRange;
}): string {
  const params = new URLSearchParams();
  params.set("tab", input.tab);
  if (input.dimension) params.set("dimension", input.dimension);
  appendRange(params, input.range);
  return `/api/admin/statistics/reading/analysis?${params.toString()}`;
}

export function readingCategoryApiPath(input: {
  tab: ReadingMaterialTab;
  dimension: ReadingCategoryDimension;
  category: string;
  range: NavigationRange;
  page: number;
  pageSize?: number;
}): string {
  const params = new URLSearchParams();
  params.set("tab", input.tab);
  params.set("dimension", input.dimension);
  appendRange(params, input.range);
  params.set("page", String(Math.max(1, input.page)));
  if (input.pageSize) params.set("pageSize", String(input.pageSize));
  return `/api/admin/statistics/reading/categories/${encodeURIComponent(input.category)}?${params.toString()}`;
}

export function readingMaterialDetailApiPath(input: {
  itemId: string;
  tab: ReadingMaterialTab;
  range: NavigationRange;
}): string {
  const params = new URLSearchParams();
  params.set("tab", input.tab);
  appendRange(params, input.range);
  return `/api/admin/statistics/reading/materials/${encodeURIComponent(input.itemId)}?${params.toString()}`;
}

export function readingQuestionDetailApiPath(input: {
  itemId: string;
  pointIdentity: string;
  tab: ReadingMaterialTab;
  context: "material" | "rap-category";
  category?: string | null;
  range: NavigationRange;
}): string {
  const params = new URLSearchParams();
  params.set("tab", input.tab);
  params.set("context", input.context);
  if (input.context === "rap-category" && input.category?.trim()) {
    params.set("category", input.category.trim());
  }
  appendRange(params, input.range);
  return `/api/admin/statistics/reading/materials/${encodeURIComponent(input.itemId)}/questions/${encodeURIComponent(input.pointIdentity)}?${params.toString()}`;
}

export function readingQuestionErrorApiPath(input: {
  itemId: string;
  pointIdentity: string;
  tab: ReadingMaterialTab;
  context: "material" | "rap-category";
  category?: string | null;
  range: NavigationRange;
  selection: "all" | "first";
  page: number;
}): string {
  const params = new URLSearchParams();
  params.set("tab", input.tab);
  params.set("context", input.context);
  if (input.context === "rap-category" && input.category?.trim()) {
    params.set("category", input.category.trim());
  }
  appendRange(params, input.range);
  params.set("selection", input.selection);
  params.set("page", String(Math.max(1, input.page)));
  return `/api/admin/statistics/reading/materials/${encodeURIComponent(input.itemId)}/questions/${encodeURIComponent(input.pointIdentity)}/errors?${params.toString()}`;
}

export function readingQuestionErrorStudentsApiPath(input: {
  itemId: string;
  pointIdentity: string;
  tab: ReadingMaterialTab;
  context: "material" | "rap-category";
  category?: string | null;
  range: NavigationRange;
  selection: "all" | "first";
  answerGroupKey: string;
  page: number;
}): string {
  const params = new URLSearchParams();
  params.set("tab", input.tab);
  params.set("context", input.context);
  if (input.context === "rap-category" && input.category?.trim()) {
    params.set("category", input.category.trim());
  }
  appendRange(params, input.range);
  params.set("selection", input.selection);
  params.set("key", input.answerGroupKey);
  params.set("page", String(Math.max(1, input.page)));
  return `/api/admin/statistics/reading/materials/${encodeURIComponent(input.itemId)}/questions/${encodeURIComponent(input.pointIdentity)}/errors/students?${params.toString()}`;
}

export function readingFullSetDetailApiPath(input: {
  fullSetId: string;
  range: NavigationRange;
}): string {
  const params = new URLSearchParams();
  appendRange(params, input.range);
  return `/api/admin/statistics/reading/full-sets/${encodeURIComponent(input.fullSetId)}?${params.toString()}`;
}

function detailParams(input: ReadingDetailNavigation) {
  const params = new URLSearchParams();
  params.set("tab", input.tab);
  params.set("source", input.source);
  appendRange(params, input.range);
  appendSearchAndPages(params, input.home?.search, input.home?.pages);
  if (input.source === "category") {
    const category = input.category?.trim();
    if (category) params.set("category", category);
    const dimension = input.dimension?.trim();
    if (dimension) params.set("dimension", dimension);
    if (input.categoryPages && input.categoryPages > 1) {
      params.set("categoryPages", String(clampPages(input.categoryPages)));
    }
  }
  return params;
}

function appendRange(params: URLSearchParams, range?: NavigationRange) {
  if (!range || range.kind === "all") return;
  statisticsRangeSearchParams(range).forEach((value, key) => params.set(key, value));
}

function appendSearchAndPages(
  params: URLSearchParams,
  search?: string,
  pages?: number
) {
  const normalized = search?.trim();
  if (normalized) params.set("search", normalized);
  const safePages = clampPages(pages);
  if (safePages > 1) params.set("pages", String(safePages));
}

export function clampPages(value: number | undefined) {
  if (!value || !Number.isFinite(value)) return 1;
  return Math.min(Math.max(Math.round(value), 1), 20);
}
