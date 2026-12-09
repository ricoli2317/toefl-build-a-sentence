/**
 * Server-side BAS catalogue index.
 *
 * The Phase 1 ranking RPC can only filter by item id. The Admin API therefore
 * resolves display number, set title, first-seen date and question content to
 * item ids in one server-side read of the small BAS catalogue, then passes the
 * ids to the RPC. Ranking, time-range filtering, pagination and aggregation
 * stay in PostgreSQL.
 */

export type BasCatalogItemSeed = {
  itemId: string;
  displayNumber: string | null;
  displayTitle: string | null;
  firstSeenDate: string | null;
  isActive: boolean;
};

export type BasCatalogSourceSeed = {
  itemId: string;
  sourceSetId: string | null;
  isCanonical: boolean;
};

export type BasCatalogQuestionSeed = {
  questionId: string;
  setId: string | null;
  questionOrder: number | null;
  prompt: string;
  finalSentence: string;
  sentenceTemplate: string;
  grammarTags: string;
};

export type BasCatalogItem = {
  itemId: string;
  displayNumber: string | null;
  displayTitle: string | null;
  firstSeenDate: string | null;
  isActive: boolean;
  canonicalSetId: string | null;
  sourceSetIds: string[];
  title: string;
  searchText: string;
  /** Exact display-number keys, including a zero-trimmed form. */
  numberKeys: string[];
};

export type BasCatalog = {
  items: BasCatalogItem[];
  byItemId: Map<string, BasCatalogItem>;
  setTitleBySetId: Map<string, string>;
};

export function normalizeSearchText(value: string | null | undefined): string {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function buildDisplayNumberKeys(value: string | null | undefined): string[] {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return [];
  const match = /^(\d+)([a-z]*)$/.exec(raw);
  if (!match) return [raw];
  const digits = match[1].replace(/^0+(?=\d)/, "");
  const trimmed = `${digits}${match[2]}`;
  return raw === trimmed ? [raw] : [raw, trimmed];
}

export function buildDateSearchTokens(value: string | null | undefined): string[] {
  const text = String(value ?? "").trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return [];
  const year = match[1];
  const month = match[2];
  const day = match[3];
  const monthNumber = String(Number(month));
  const dayNumber = String(Number(day));
  return Array.from(new Set([
    `${year}-${month}-${day}`,
    `${year}/${month}/${day}`,
    `${year}.${month}.${day}`,
    `${year}${month}${day}`,
    `${month}-${day}`,
    `${month}/${day}`,
    `${month}.${day}`,
    `${month}${day}`,
    `${monthNumber}.${dayNumber}`,
    `${monthNumber}-${dayNumber}`,
    `${monthNumber}/${dayNumber}`,
    `${year}年${monthNumber}月${dayNumber}日`
  ]));
}

export function buildBasCatalog(input: {
  items: BasCatalogItemSeed[];
  sources: BasCatalogSourceSeed[];
  questions: BasCatalogQuestionSeed[];
  setTitles: ReadonlyMap<string, string>;
}): BasCatalog {
  const sourcesByItem = new Map<string, BasCatalogSourceSeed[]>();
  for (const source of input.sources) {
    if (!source.sourceSetId) continue;
    const list = sourcesByItem.get(source.itemId) ?? [];
    list.push(source);
    sourcesByItem.set(source.itemId, list);
  }

  const questionsBySet = new Map<string, BasCatalogQuestionSeed[]>();
  for (const question of input.questions) {
    if (!question.setId) continue;
    const list = questionsBySet.get(question.setId) ?? [];
    list.push(question);
    questionsBySet.set(question.setId, list);
  }
  Array.from(questionsBySet.values()).forEach((list) => {
    list.sort((left, right) => {
      const leftOrder = left.questionOrder ?? Number.MAX_SAFE_INTEGER;
      const rightOrder = right.questionOrder ?? Number.MAX_SAFE_INTEGER;
      return leftOrder - rightOrder || left.questionId.localeCompare(right.questionId);
    });
  });

  const items = input.items.map((seed) => {
    const itemSources = [...(sourcesByItem.get(seed.itemId) ?? [])].sort((left, right) => {
      const leftSet = left.sourceSetId ?? "";
      const rightSet = right.sourceSetId ?? "";
      return leftSet.localeCompare(rightSet);
    });
    const canonicalSource =
      itemSources.find((source) => source.isCanonical) ?? itemSources[0] ?? null;
    const canonicalSetId = canonicalSource?.sourceSetId ?? null;
    const sourceSetIds = Array.from(new Set(
      itemSources
        .map((source) => source.sourceSetId)
        .filter((value): value is string => Boolean(value))
    )).sort();

    const setTitles = sourceSetIds
      .map((setId) => input.setTitles.get(setId) ?? "")
      .filter(Boolean);

    const title =
      (canonicalSetId ? input.setTitles.get(canonicalSetId) : null) ??
      seed.displayTitle?.trim() ??
      canonicalSetId ??
      seed.displayNumber?.trim() ??
      "未命名套题";

    const contentText = sourceSetIds
      .flatMap((setId) => questionsBySet.get(setId) ?? [])
      .map((question) => [
        question.prompt,
        question.finalSentence,
        question.sentenceTemplate
      ].filter(Boolean).join(" "))
      .join(" ");

    const searchText = normalizeSearchText([
      seed.displayTitle,
      title,
      canonicalSetId,
      ...sourceSetIds,
      ...setTitles,
      ...buildDateSearchTokens(seed.firstSeenDate),
      contentText
    ].filter(Boolean).join(" "));

    const item: BasCatalogItem = {
      itemId: seed.itemId,
      displayNumber: seed.displayNumber,
      displayTitle: seed.displayTitle,
      firstSeenDate: seed.firstSeenDate,
      isActive: seed.isActive,
      canonicalSetId,
      sourceSetIds,
      title,
      searchText,
      numberKeys: buildDisplayNumberKeys(seed.displayNumber)
    };
    return item;
  });

  items.sort((left, right) => {
    const leftNumber = left.displayNumber ?? "";
    const rightNumber = right.displayNumber ?? "";
    return leftNumber.localeCompare(rightNumber, "en") ||
      left.title.localeCompare(right.title, "zh-CN") ||
      left.itemId.localeCompare(right.itemId);
  });

  return {
    items,
    byItemId: new Map(items.map((item) => [item.itemId, item])),
    setTitleBySetId: new Map(input.setTitles)
  };
}

/**
 * Every normalized query token must match the catalogue entry. A token that is
 * an existing display number (for example 071 or 057A) is matched exactly, so
 * it cannot leak into another set's source id such as 202607-0711-1. Other
 * tokens search title, date and question content.
 */
export function searchBasCatalog(
  items: BasCatalogItem[],
  query: string | null | undefined
): string[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return items.map((item) => item.itemId);
  const tokens = normalized.split(" ").filter(Boolean);
  const allNumberKeys = new Set(items.flatMap((item) => item.numberKeys));
  return items
    .filter((item) => tokens.every((token) => {
      const numberShape = /^(\d{3,5}|\d{1,5}[a-z])$/.test(token);
      const exactNumber = numberShape && allNumberKeys.has(token);
      return exactNumber
        ? item.numberKeys.includes(token)
        : item.searchText.includes(token);
    }))
    .map((item) => item.itemId);
}
