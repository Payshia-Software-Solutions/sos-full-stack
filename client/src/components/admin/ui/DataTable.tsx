"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { EmptyState } from "./EmptyState";
import { compareValues, filterRows, newTableQuery, pageBounds, type SortValue, type TableQuery } from "./table-state";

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
};

export type DataTableFilter<T> = {
  key: string;
  label: string;
  /** Not needed when the server filters. */
  value?: (row: T) => string;
  options: (string | { value: string; label: string })[];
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

const ALL = "__all__";
const PAGE_SIZES = [10, 25, 50, 100];

/**
 * A searchable, sortable list of records. Below the md width each row becomes a card.
 * All rows are in the browser, which is fine up to a few thousand. For a bigger list pass remote.
 */
export function DataTable<T>({
  rows, columns, getRowId, remote, loading = false, error, onRetry, searchText, searchPlaceholder = "Search",
  filters = [], bulkActions, toolbar, pageSize = 50, emptyTitle = "Nothing here yet", emptyDescription,
}: {
  rows: T[] | undefined;
  columns: DataTableColumn<T>[];
  getRowId: (row: T) => string;
  remote?: DataTableRemote;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  /** The text of a row that search looks in. Leave out for no search box; a remote table always has one. */
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  filters?: DataTableFilter<T>[];
  /** Adds row checkboxes. Gets only ticked rows that match the current search and filters. */
  bulkActions?: (selected: T[], clear: () => void) => ReactNode;
  toolbar?: ReactNode;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: ReactNode;
}) {
  const [localQuery, setLocalQuery] = useState(() => newTableQuery(pageSize));
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const clearSelection = () => setSelectedIds(new Set());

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

  const total = remote ? remote.total : sorted.length;
  const { page, pageCount, start, end } = pageBounds(total, query.page, query.pageSize);
  const pageRows = remote ? sorted : sorted.slice(start, end);
  const selected = bulkActions ? sorted.filter((row) => selectedIds.has(getRowId(row))) : [];
  const pageSelected = pageRows.filter((row) => selectedIds.has(getRowId(row))).length;

  const isFiltered = search.trim() !== "" || Object.keys(chosen).length > 0;
  const columnCount = columns.length + (bulkActions ? 1 : 0);

  const chooseFilter = (key: string, value: string) => {
    const { [key]: _previous, ...rest } = chosen;
    changeQuery({ filters: value === ALL ? rest : { ...rest, [key]: value } });
  };

  const goToPage = (text: string) => {
    const asked = Math.min(Math.max(1, parseInt(text, 10) || page), pageCount);
    if (asked !== page) changeQuery({ page: asked });
    return asked;
  };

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

  const body = () => {
    if (error && !rows) {
      return message(
        <EmptyState title="Could not load this list" description={error} action={onRetry && <Button variant="outline" onClick={onRetry}>Try again</Button>} />
      );
    }
    if (loading && !rows) {
      return Array.from({ length: 5 }, (_, i) => (
        <TableRow key={i} className="max-md:block"><TableCell className="max-md:block" colSpan={columnCount}><Skeleton className="h-5 w-full" /></TableCell></TableRow>
      ));
    }
    if (pageRows.length === 0) {
      return message(
        isFiltered
          ? <EmptyState title="No matches" description="Nothing fits this search and these filters." action={<Button variant="outline" onClick={() => changeQuery({ search: "", filters: {} })}>Clear search and filters</Button>} />
          : <EmptyState title={emptyTitle} description={emptyDescription} />
      );
    }
    return pageRows.map((row) => {
      const id = getRowId(row);
      const isSelected = selectedIds.has(id);
      return (
        <TableRow key={id} data-state={isSelected && bulkActions ? "selected" : undefined} className="max-md:block max-md:py-2">
          {bulkActions && (
            <TableCell className="w-10 py-3 max-md:block max-md:w-auto max-md:py-1.5">
              <Checkbox checked={isSelected} onCheckedChange={(on) => select([row], on === true)} aria-label="Select row" />
            </TableCell>
          )}
          {columns.map((column) => (
            <TableCell key={column.key} className={cn("py-3 max-md:flex max-md:items-center max-md:justify-between max-md:gap-4 max-md:py-1.5", column.align === "right" && "tabular-nums md:text-right")}>
              <span className="shrink-0 text-muted-foreground md:hidden">{column.header}</span>
              {/* On a computer this wrapper adds no box */}
              <div className="min-w-0 break-words text-right md:contents">{column.cell(row)}</div>
            </TableCell>
          ))}
        </TableRow>
      );
    });
  };

  return (
    <Card className="overflow-hidden">
      {(searchText || remote || filters.length > 0 || toolbar) && (
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          {(searchText || remote) && (
            <div className="relative min-w-48 flex-1 sm:max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                className="pl-9"
                value={search}
                onChange={(event) => changeQuery({ search: event.target.value })}
              />
            </div>
          )}
          {filters.map((filter) => (
            <Select key={filter.key} value={chosen[filter.key] ?? ALL} onValueChange={(value) => chooseFilter(filter.key, value)}>
              <SelectTrigger className="w-auto min-w-36 gap-2" aria-label={filter.label}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{filter.label}: all</SelectItem>
                {filter.options.map((option) => {
                  const { value, label } = typeof option === "string" ? { value: option, label: option } : option;
                  return <SelectItem key={value} value={value}>{label}</SelectItem>;
                })}
              </SelectContent>
            </Select>
          ))}
          {toolbar && <div className="ml-auto flex items-center gap-2">{toolbar}</div>}
        </div>
      )}

      {bulkActions && selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-accent px-3 py-2 text-sm text-accent-foreground">
          <span className="font-medium">{selected.length.toLocaleString()} selected</span>
          {bulkActions(selected, clearSelection)}
          {pageSelected < pageRows.length && (
            <Button variant="ghost" size="sm" className="md:hidden" onClick={() => select(pageRows, true)}>Select page</Button>
          )}
          <Button variant="ghost" size="sm" className="ml-auto" onClick={clearSelection}>Clear</Button>
        </div>
      )}

      <Table className={cn("transition-opacity max-md:block", remote?.updating && "opacity-60")} aria-busy={remote?.updating}>
        <TableHeader className="max-md:hidden">
          <TableRow className="bg-muted/50 hover:bg-muted/50">
            {bulkActions && (
              <TableHead className="h-10 w-10">
                <Checkbox
                  checked={pageSelected === 0 ? false : pageSelected === pageRows.length ? true : "indeterminate"}
                  onCheckedChange={(on) => select(pageRows, on === true)}
                  aria-label="Select all rows on this page"
                />
              </TableHead>
            )}
            {columns.map((column) => {
              const direction = sort?.key === column.key ? (sort.descending ? "descending" : "ascending") : undefined;
              const SortIcon = direction === "ascending" ? ArrowUp : direction === "descending" ? ArrowDown : ChevronsUpDown;
              return (
                <TableHead key={column.key} aria-sort={direction} className={cn("h-10 whitespace-nowrap", column.align === "right" && "text-right")}>
                  {(remote ? column.sortable : column.sortValue) ? (
                    <button type="button" onClick={() => toggleSort(column.key)} className="inline-flex items-center gap-1 rounded hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {column.header}
                      <SortIcon className={cn("h-3.5 w-3.5", !direction && "opacity-50")} aria-hidden />
                    </button>
                  ) : column.header}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody className="max-md:block">{body()}</TableBody>
      </Table>

      {pageRows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-sm text-muted-foreground">
          <span>{(start + 1).toLocaleString()}-{end.toLocaleString()} of {total.toLocaleString()}</span>
          {total > PAGE_SIZES[0] && (
            <div className="flex items-center gap-2 sm:ml-auto">
              <span>Rows</span>
              <Select value={String(query.pageSize)} onValueChange={(size) => changeQuery({ pageSize: Number(size) })}>
                <SelectTrigger className="h-8 w-[4.5rem]" aria-label="Rows on each page"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[...new Set([...PAGE_SIZES, query.pageSize])].sort((a, b) => a - b).map((size) => (
                    <SelectItem key={size} value={String(size)}>{size}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {pageCount > 1 && (
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" className="h-8 w-8" disabled={page === 1} onClick={() => changeQuery({ page: page - 1 })} aria-label="Previous page">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span>Page</span>
              <Input
                key={page}
                defaultValue={page}
                inputMode="numeric"
                aria-label="Page number"
                className="h-8 w-14 px-1 text-center tabular-nums"
                onBlur={(event) => { event.target.value = String(goToPage(event.target.value)); }}
                onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
              />
              <span className="tabular-nums">of {pageCount.toLocaleString()}</span>
              <Button variant="ghost" size="icon" className="h-8 w-8" disabled={page === pageCount} onClick={() => changeQuery({ page: page + 1 })} aria-label="Next page">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
