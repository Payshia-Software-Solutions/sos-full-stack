export type SortValue = string | number | null | undefined;
export type Sort = { key: string; descending: boolean };

/** What the user asked a table to show. */
export type TableQuery = {
  search: string;
  /** Chosen value by filter key. A filter that shows everything is left out. */
  filters: Record<string, string>;
  sort: Sort | null;
  page: number;
  pageSize: number;
};

export const newTableQuery = (pageSize: number): TableQuery => ({ search: "", filters: {}, sort: null, page: 1, pageSize });

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Empty values go last in both directions. */
export const compareValues = (a: SortValue, b: SortValue, descending: boolean): number => {
  const emptyA = a === null || a === undefined || a === "";
  const emptyB = b === null || b === undefined || b === "";
  if (emptyA || emptyB) return Number(emptyA) - Number(emptyB);
  const order = typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b));
  return descending ? -order : order;
};

/** Rows that contain every word of the search and match every chosen filter. */
export const filterRows = <T>(
  rows: T[],
  search: string,
  searchText: ((row: T) => string) | undefined,
  filters: { chosen: string | undefined; value: (row: T) => string }[]
): T[] => {
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const active = filters.filter((filter) => filter.chosen !== undefined);
  return rows.filter((row) => {
    if (!active.every((filter) => filter.value(row) === filter.chosen)) return false;
    if (words.length === 0 || !searchText) return true;
    const text = searchText(row).toLowerCase();
    return words.every((word) => text.includes(word));
  });
};

/** The page that exists closest to the asked one, so filtering never leaves the user on an empty page. */
export const pageBounds = (total: number, page: number, pageSize: number) => {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * pageSize;
  return { page: current, pageCount, start, end: Math.min(start + pageSize, total) };
};

export type RowGroup<T> = { label: string; rows: T[] };

/** Rows put together by a label, in label order. Rows without one come last. */
export const groupRows = <T>(rows: T[], value: (row: T) => string | null | undefined): RowGroup<T>[] => {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const label = value(row) || "";
    const group = groups.get(label);
    if (group) group.push(row);
    else groups.set(label, [row]);
  }
  return [...groups]
    .sort(([a], [b]) => compareValues(a, b, false))
    .map(([label, rows]) => ({ label: label || "None", rows }));
};

export const sumRows = <T>(rows: T[], value: (row: T) => SortValue): number =>
  rows.reduce((sum, row) => sum + (Number(value(row)) || 0), 0);
