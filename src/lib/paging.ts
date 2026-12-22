/** Rows a console table shows at a time. */
export const PAGE_ROWS = 7;

export interface Page<T> {
  rows: T[];
  /** This page and how many there are, from 1. */
  page: number;
  pages: number;
  /** The rows shown, counted from 1: "8 to 12 of 12". */
  from: number;
  to: number;
  total: number;
}

/** The page an address asks for. A wrong or old number gives the closest page there is. */
export function pageOf<T>(all: T[], asked: unknown): Page<T> {
  const pages = Math.max(1, Math.ceil(all.length / PAGE_ROWS));
  const wanted = typeof asked === 'string' && /^\d{1,6}$/.test(asked) ? Number(asked) : 1;
  const page = Math.min(Math.max(wanted, 1), pages);
  const start = (page - 1) * PAGE_ROWS;
  const rows = all.slice(start, start + PAGE_ROWS);
  return {
    rows,
    page,
    pages,
    from: rows.length ? start + 1 : 0,
    to: start + rows.length,
    total: all.length,
  };
}

/** The address of a page of a list, with the filters that are on. */
export function pageHref(
  path: string,
  filters: Record<string, string | undefined>,
  page: number,
): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) if (value) query.set(name, value);
  query.set('page', String(page));
  return `${path}?${query}`;
}
