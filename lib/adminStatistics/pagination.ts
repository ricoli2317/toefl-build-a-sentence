/**
 * Admin statistics metadata pagination.
 *
 * The project's PostgREST row cap is 1000. We keep requesting pages until an
 * empty page arrives instead of stopping on a short page, which also works if
 * a deployment uses a smaller cap. Metadata only: statistics themselves are
 * always aggregated and paged by PostgreSQL.
 */

export const ADMIN_STATISTICS_READ_PAGE_SIZE = 1000;

type PageError = { message: string };
type PageResult<T> = { data: T[] | null; error: PageError | null };

export type ReadAllRowsOptions = {
  pageSize?: number;
  maxPages?: number;
};

export async function readAllRows<T>(
  readPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  options: ReadAllRowsOptions = {}
): Promise<{ data: T[] | null; error: PageError | null }> {
  const pageSize = Math.max(1, options.pageSize ?? ADMIN_STATISTICS_READ_PAGE_SIZE);
  const maxPages = Math.max(1, options.maxPages ?? 200);
  const rows: T[] = [];
  let from = 0;

  for (let page = 0; page < maxPages; page += 1) {
    const result = await readPage(from, from + pageSize - 1);
    if (result.error) return { data: null, error: result.error };
    const batch = result.data ?? [];
    if (batch.length === 0) return { data: rows, error: null };
    rows.push(...batch);
    from += batch.length;
  }

  return { data: null, error: { message: "ADMIN_STATISTICS_METADATA_PAGE_LIMIT" } };
}
