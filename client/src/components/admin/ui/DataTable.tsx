"use client";

import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { Pager, SearchBox, SelectionBar, TickMenu, type Chip } from "./DataTableToolbar";
import { EmptyState } from "./EmptyState";
import { compareValues, filterRows, groupRows, newTableQuery, pageBounds, sumRows, type SortValue, type TableQuery } from "./table-state";

export type DataTableColumn<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Makes the column sortable. */
  sortValue?: (row: T) => SortValue;
  /** Makes the column sortable when the server sorts. */
  sortable?: boolean;
  /** "right" for amounts and counts. */
  align?: "left" | "right";
  /** Adds up sortValue at the bottom and on each group. Not for a remote table, which has only one page of rows. */
  total?: boolean;
  /** Lets staff show or hide the column. "hidden" starts hidden. */
  optional?: "shown" | "hidden";
};

export type DataTableFilter<T> = {
  key: string;
  label: string;
  /** Not needed when the server filters. */
  value?: (row: T) => string;
  options: (string | { value: string; label: string })[];
};

export type DataTableGrouping<T> = {
  key: string;
  label: string;
  value: (row: T) => string | null | undefined;
};

/** For a list that the server searches, sorts and pages. rows then holds one page. */
export type DataTableRemote = {
  query: TableQuery;
  onQueryChange: (query: TableQuery) => void;
  /** Matching rows on all pages. */
  total: number;
  /** True while older rows are shown and new ones load. */
  updating?: boolean;
};

/** Search, filters, sort and page by table name. Only in memory, because a search can hold the name of a student. */
const rememberedQueries = new Map<string, TableQuery>();

const optionOf = (option: string | { value: string; label: string }) =>
  typeof option === "string" ? { value: option, label: option } : option;

const formatTotal = (sum: number) => sum.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** A click on a link, button or tick in a row is not a click on the row. */
const isRowClick = (event: MouseEvent<HTMLElement>) => {
  const target = event.target as HTMLElement;
  return event.currentTarget.contains(target)
    && !target.closest("a, button, input, label")
    && !window.getSelection()?.toString();
};

/**
 * A list of records in the style of Odoo: one search box with chips, filters, groups, totals, and rows
 * that open on a click. Below the md width each row becomes a card.
 * All rows are in the browser, which is fine up to a few thousand. For a bigger list pass remote.
 */
export function DataTable<T>({
  rows, columns, getRowId, rowAction, remote, loading = false, error, onRetry, searchText, searchPlaceholder = "Search",
  filters = [], startFilters, groupings = [], bulkActions, toolbar, pageSize = 50, saveColumnsAs, rememberAs, compact = false, emptyTitle = "Nothing here yet", emptyDescription,
}: {
  rows: T[] | undefined;
  columns: DataTableColumn<T>[];
  getRowId: (row: T) => string;
  /** What a click on the row does. Return nothing for a row that cannot be opened. Keep a link or button in the row for the keyboard. */
  rowAction?: (row: T) => (() => void) | undefined;
  remote?: DataTableRemote;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  /** The text of a row that search looks in. Leave out for no search box; a remote table always has one. */
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  filters?: DataTableFilter<T>[];
  /** Filters that are on when the page opens, by filter key. For a remote table put them in the query. */
  startFilters?: Record<string, string>;
  /** What rows can be grouped by. Not for a remote table. */
  groupings?: DataTableGrouping<T>[];
  /** Adds row checkboxes. Gets only ticked rows that match the current search and filters. */
  bulkActions?: (selected: T[], clear: () => void) => ReactNode;
  /** Buttons at the right of the search box. A function gets the rows that match, such as for an export. */
  toolbar?: ReactNode | ((matching: T[]) => ReactNode);
  pageSize?: number;
  /** A name, unique to this table, to remember on this browser which columns are shown. */
  saveColumnsAs?: string;
  /** A name, unique to this table, to keep the search, filters, sort and page for when the user comes back. Until the browser tab reloads. Not for a remote table. */
  rememberAs?: string;
  /** For a table with many columns: less space between them, and long headers use two lines. */
  compact?: boolean;
  emptyTitle?: string;
  emptyDescription?: ReactNode;
}) {
  const [localQuery, setLocalQuery] = useState<TableQuery>(() => (rememberAs && rememberedQueries.get(rememberAs)) || { ...newTableQuery(pageSize), filters: startFilters ?? {} });
  useEffect(() => {
    if (rememberAs) rememberedQueries.set(rememberAs, localQuery);
  }, [rememberAs, localQuery]);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const [groupKey, setGroupKey] = useState<string | null>(null);
  /** How many rows each open group shows. */
  const [openGroups, setOpenGroups] = useState<Record<string, number>>({});
  const [toggledColumns, setToggledColumns] = useState<Record<string, boolean>>({});
  const clearSelection = () => setSelectedIds(new Set());

  const storageKey = saveColumnsAs && `table_columns_${saveColumnsAs}`;
  useEffect(() => {
    if (!storageKey) return;
    try {
      setToggledColumns(JSON.parse(localStorage.getItem(storageKey) ?? "{}") ?? {});
    } catch {
      // Unreadable: keep the default columns
    }
  }, [storageKey]);

  const isShown = (column: DataTableColumn<T>) => !column.optional || (toggledColumns[column.key] ?? column.optional === "shown");
  const shown = columns.filter(isShown);
  const toggleColumn = (column: DataTableColumn<T>) => {
    const next = { ...toggledColumns, [column.key]: !isShown(column) };
    setToggledColumns(next);
    try {
      if (storageKey) localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Storage is full or blocked: the choice lasts until the page closes
    }
  };

  const isRemote = remote !== undefined;
  const query = remote?.query ?? localQuery;
  const { search, filters: chosen, sort } = query;

  /** Everything but a page change goes back to the first page. */
  const changeQuery = (change: Partial<TableQuery>) => {
    const next = { ...query, page: 1, ...change };
    if (!remote) return setLocalQuery(next);
    // Ticked rows on another page are not loaded, so they could not be acted on
    clearSelection();
    remote.onQueryChange(next);
  };

  const matching = useMemo(
    () => isRemote
      ? rows ?? []
      : filterRows(rows ?? [], search, searchText, filters.flatMap((f) => (f.value ? [{ chosen: chosen[f.key], value: f.value }] : []))),
    [isRemote, rows, search, searchText, filters, chosen]
  );
  const sorted = useMemo(() => {
    const sortValue = !isRemote && sort && columns.find((column) => column.key === sort.key)?.sortValue;
    return sortValue ? [...matching].sort((a, b) => compareValues(sortValue(a), sortValue(b), sort.descending)) : matching;
  }, [isRemote, matching, columns, sort]);

  const grouping = isRemote ? undefined : groupings.find(({ key }) => key === groupKey);
  const groups = useMemo(() => (grouping ? groupRows(sorted, grouping.value) : null), [grouping, sorted]);

  const total = remote ? remote.total : sorted.length;
  const { page, pageCount, start, end } = pageBounds(total, query.page, query.pageSize);
  const visibleRows = groups
    ? groups.flatMap((group) => group.rows.slice(0, openGroups[group.label] ?? 0))
    : remote ? sorted : sorted.slice(start, end);
  const selected = bulkActions ? sorted.filter((row) => selectedIds.has(getRowId(row))) : [];
  const visibleSelected = visibleRows.filter((row) => selectedIds.has(getRowId(row))).length;

  const isFiltered = search.trim() !== "" || Object.keys(chosen).length > 0;
  const columnCount = shown.length + (bulkActions ? 1 : 0);
  const firstTotal = isRemote ? -1 : shown.findIndex((column) => column.total);
  const hasTotals = firstTotal > 0;

  const chooseFilter = (key: string, value: string) => {
    const { [key]: previous, ...rest } = chosen;
    changeQuery({ filters: previous === value ? rest : { ...rest, [key]: value } });
  };

  const chooseGroup = (key: string | null) => {
    setGroupKey((current) => (current === key ? null : key));
    setOpenGroups({});
  };

  const chips: Chip[] = filters.flatMap(({ key, label, options }) => {
    const value = chosen[key];
    if (value === undefined) return [];
    const option = options.map(optionOf).find((o) => o.value === value);
    return [{ key, label: `${label}: ${option?.label ?? value}`, onRemove: () => chooseFilter(key, value) }];
  });
  if (grouping) chips.push({ key: "group", label: `Grouped by ${grouping.label.toLowerCase()}`, onRemove: () => chooseGroup(null) });

  const select = (changed: T[], on: boolean) =>
    setSelectedIds((current) => {
      const next = new Set(current);
      changed.forEach((row) => (on ? next.add(getRowId(row)) : next.delete(getRowId(row))));
      return next;
    });

  // Ascending, then descending, then back to the original order
  const toggleSort = (key: string) => {
    if (sort?.key !== key) return changeQuery({ sort: { key, descending: false } });
    changeQuery({ sort: sort.descending ? null : { key, descending: true } });
  };

  const message = (content: ReactNode) => (
    <TableRow className="hover:bg-transparent max-md:block"><TableCell className="max-md:block" colSpan={columnCount}>{content}</TableCell></TableRow>
  );

  /** The sums, each under its own column, for a group or for the whole list. */
  const totalCells = (of: T[]) => shown.slice(firstTotal).map((column) => (
    <TableCell key={column.key} className={cn("whitespace-nowrap py-2 tabular-nums max-md:block max-md:py-0 max-md:empty:hidden md:text-right", compact && "md:px-2")}>
      {column.total && column.sortValue && (
        <><span className="font-normal text-muted-foreground md:hidden">{column.header} </span>{formatTotal(sumRows(of, column.sortValue))}</>
      )}
    </TableCell>
  ));

  const renderRow = (row: T) => {
    const id = getRowId(row);
    const isSelected = bulkActions !== undefined && selectedIds.has(id);
    const open = rowAction?.(row);
    return (
      <TableRow
        key={id}
        data-state={isSelected ? "selected" : undefined}
        className={cn("data-[state=selected]:bg-accent max-md:relative max-md:block max-md:py-2", open && "cursor-pointer")}
        onClick={open && ((event) => { if (isRowClick(event)) open(); })}
      >
        {bulkActions && (
          <TableCell className="w-10 py-2 max-md:block max-md:w-auto max-md:py-1.5">
            <Checkbox className="block" checked={isSelected} onCheckedChange={(on) => select([row], on === true)} aria-label="Select row" />
          </TableCell>
        )}
        {shown.map((column) => (
          <TableCell key={column.key} className={cn("py-2 max-md:flex max-md:items-center max-md:justify-between max-md:gap-4 max-md:py-1", column.align === "right" && "tabular-nums md:text-right", compact && "md:px-2 md:first:pl-4 md:last:pr-4")}>
            <span className="shrink-0 text-muted-foreground md:hidden">{column.header}</span>
            {/* On a computer this wrapper adds no box */}
            <div className="min-w-0 break-words max-md:text-right md:contents">{column.cell(row)}</div>
          </TableCell>
        ))}
      </TableRow>
    );
  };

  const renderGroup = ({ label, rows: members }: { label: string; rows: T[] }) => {
    const limit = openGroups[label] ?? 0;
    const setLimit = (rowLimit: number) => setOpenGroups((current) => ({ ...current, [label]: rowLimit }));
    const toggle = () => setLimit(limit > 0 ? 0 : query.pageSize);
    return [
      <TableRow key={`group ${label}`} className="cursor-pointer bg-muted/40 font-medium max-md:flex max-md:flex-wrap max-md:items-center max-md:justify-between max-md:py-2"
        onClick={(event) => { if (isRowClick(event)) toggle(); }}>
        <TableCell className="py-2 max-md:block max-md:py-0" colSpan={hasTotals ? firstTotal + (bulkActions ? 1 : 0) : columnCount}>
          <button type="button" onClick={toggle} aria-expanded={limit > 0} className="inline-flex items-center gap-1.5 rounded text-left align-middle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <ChevronRight className={cn("h-4 w-4 shrink-0 transition-transform", limit > 0 && "rotate-90")} aria-hidden />
            {label} <span className="font-normal text-muted-foreground">({members.length.toLocaleString()})</span>
          </button>
        </TableCell>
        {hasTotals && totalCells(members)}
      </TableRow>,
      ...members.slice(0, limit).map(renderRow),
      ...(limit > 0 && members.length > limit
        ? [
            <TableRow key={`more ${label}`} className="hover:bg-transparent max-md:block">
              <TableCell className="py-1 max-md:block" colSpan={columnCount}>
                <Button variant="link" size="sm" className="px-0" onClick={() => setLimit(limit + query.pageSize)}>
                  Show more ({(members.length - limit).toLocaleString()} left)
                </Button>
              </TableCell>
            </TableRow>,
          ]
        : []),
    ];
  };

  const body = () => {
    if (error && !rows) {
      return message(
        <EmptyState title="Could not load this list" description={error} action={onRetry && <Button variant="outline" onClick={onRetry}>Try again</Button>} />
      );
    }
    if (loading && !rows) {
      return Array.from({ length: 8 }, (_, i) => (
        <TableRow key={i} className="max-md:block"><TableCell className="py-2 max-md:block" colSpan={columnCount}><Skeleton className="h-5 w-full" /></TableCell></TableRow>
      ));
    }
    if (sorted.length === 0) {
      return message(
        isFiltered
          ? <EmptyState title="No matches" description="Nothing fits this search and these filters." action={<Button variant="outline" onClick={() => changeQuery({ search: "", filters: {} })}>Clear search and filters</Button>} />
          : <EmptyState title={emptyTitle} description={emptyDescription} />
      );
    }
    return groups ? groups.map(renderGroup) : visibleRows.map(renderRow);
  };

  const optionalColumns = columns.filter((column) => column.optional);
  const hasSearch = searchText !== undefined || isRemote;
  const hasMenus = filters.length > 0 || (!isRemote && groupings.length > 0);
  const pager = (className: string) => sorted.length > 0 && (
    groups
      ? <span className={cn("px-2 text-sm text-muted-foreground", className)}>{groups.length.toLocaleString()} {groups.length === 1 ? "group" : "groups"}, {total.toLocaleString()} {total === 1 ? "row" : "rows"}</span>
      : <Pager className={className} start={start} end={end} total={total} page={page} pageCount={pageCount} pageSize={query.pageSize}
          onPage={(next) => changeQuery({ page: next })} onPageSize={(size) => changeQuery({ pageSize: size })} />
  );

  return (
    <Card>
      <div className="z-10 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-t-lg border-b bg-card p-2 md:sticky md:top-0">
        {bulkActions && selected.length > 0 ? (
          <SelectionBar count={selected.length} onClear={clearSelection}>
            {bulkActions(selected, clearSelection)}
            {visibleSelected < visibleRows.length && (
              <Button variant="ghost" size="sm" className="md:hidden" onClick={() => select(visibleRows, true)}>Select page</Button>
            )}
          </SelectionBar>
        ) : (
          <>
            {hasSearch && <SearchBox value={search} placeholder={searchPlaceholder} chips={chips} onChange={(text) => changeQuery({ search: text })} />}
            {hasMenus && (
              <div className="flex items-center">
                {filters.length > 0 && (
                  <TickMenu label="Filters" icon="filter" sections={filters.map(({ key, label, options }) => ({
                    title: label,
                    items: options.map(optionOf).map(({ value, label: name }) => ({ key: value, label: name, checked: chosen[key] === value, onChange: () => chooseFilter(key, value) })),
                  }))} />
                )}
                {!isRemote && groupings.length > 0 && (
                  <TickMenu label="Group by" icon="group" sections={[{
                    items: groupings.map(({ key, label }) => ({ key, label, checked: key === groupKey, onChange: () => chooseGroup(key) })),
                  }]} />
                )}
              </div>
            )}
          </>
        )}
        <div className="ml-auto flex items-center gap-1 max-md:flex-wrap max-md:justify-end">
          {typeof toolbar === "function" ? toolbar(sorted) : toolbar}
          {pager("max-md:hidden")}
          {optionalColumns.length > 0 && (
            <TickMenu label="Columns" icon="columns" iconOnly sections={[{
              title: "Columns",
              items: optionalColumns.map((column) => ({ key: column.key, label: column.header, checked: isShown(column), onChange: () => toggleColumn(column) })),
            }]} />
          )}
        </div>
      </div>

      <Table className={cn("transition-opacity max-md:block", remote?.updating && "opacity-60")} aria-busy={remote?.updating}>
        <TableHeader className="max-md:hidden">
          <TableRow className="hover:bg-transparent">
            {bulkActions && (
              <TableHead className="h-10 w-10">
                <Checkbox
                  className="block"
                  checked={visibleSelected === 0 ? false : visibleSelected === visibleRows.length ? true : "indeterminate"}
                  disabled={visibleRows.length === 0}
                  onCheckedChange={(on) => select(visibleRows, on === true)}
                  aria-label="Select all rows on this page"
                />
              </TableHead>
            )}
            {shown.map((column) => {
              const direction = sort?.key === column.key ? (sort.descending ? "descending" : "ascending") : undefined;
              const SortIcon = direction === "descending" ? ArrowDown : ArrowUp;
              return (
                <TableHead key={column.key} aria-sort={direction} className={cn("h-10 whitespace-nowrap font-semibold text-foreground", column.align === "right" && "text-right", compact && "whitespace-normal px-2 py-2 first:pl-4 last:pr-4")}>
                  {(remote ? column.sortable : column.sortValue) ? (
                    <button type="button" onClick={() => toggleSort(column.key)}
                      className={cn("group inline-flex items-center gap-1 rounded align-middle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", column.align === "right" && "flex-row-reverse", compact && (column.align === "right" ? "text-right" : "text-left"))}>
                      {column.header}
                      {(!compact || direction) && <SortIcon className={cn("h-3.5 w-3.5 shrink-0", direction ? "text-primary" : "opacity-0 group-hover:opacity-50 group-focus-visible:opacity-50")} aria-hidden />}
                    </button>
                  ) : column.header}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody className="max-md:block">{body()}</TableBody>
        {hasTotals && sorted.length > 0 && (
          <TableFooter className="bg-transparent font-semibold max-md:block">
            <TableRow className="hover:bg-transparent max-md:flex max-md:flex-wrap max-md:justify-between max-md:py-2">
              <TableCell className="py-2 max-md:block max-md:py-0" colSpan={firstTotal + (bulkActions ? 1 : 0)}>{selected.length > 0 ? "Total of selected" : "Total"}</TableCell>
              {totalCells(selected.length > 0 ? selected : sorted)}
            </TableRow>
          </TableFooter>
        )}
      </Table>

      {/* On a phone the list is long, so the arrows are at its end */}
      {sorted.length > 0 && <div className="flex justify-end border-t p-1 md:hidden">{pager("")}</div>}
    </Card>
  );
}
