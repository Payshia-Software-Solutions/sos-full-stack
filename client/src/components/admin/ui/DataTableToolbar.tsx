"use client";

import { useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Filter, Layers, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type Choice = { key: string; label: string };
export type Chip = Choice & { onRemove: () => void };

/** The search box. What the list is filtered and grouped by sits inside it as chips. */
export function SearchBox({ value, placeholder, chips, onChange }: {
  value: string;
  placeholder: string;
  chips: Chip[];
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex min-h-9 w-full min-w-0 flex-wrap items-center gap-1 rounded-md border border-input bg-background px-2 py-1 focus-within:ring-2 focus-within:ring-ring md:w-auto md:max-w-xl md:flex-1">
      <Search className="mx-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      {chips.map((chip) => (
        <span key={chip.key} className="inline-flex max-w-full items-center rounded bg-accent pl-2 text-xs font-medium text-accent-foreground">
          <span className="truncate">{chip.label}</span>
          <button type="button" onClick={() => { chip.onRemove(); input.current?.focus(); }} aria-label={`Remove ${chip.label}`}
            className="rounded p-1.5 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        ref={input}
        value={value}
        aria-label={placeholder}
        placeholder={chips.length === 0 ? placeholder : "Search"}
        className="min-w-24 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Backspace" && value === "") chips.at(-1)?.onRemove(); }}
      />
    </div>
  );
}

/** A menu of ticks that stays open, so several can be changed at once. */
export function TickMenu({ label, icon, sections, iconOnly = false }: {
  label: string;
  icon: "filter" | "group" | "columns";
  sections: { title?: string; items: (Choice & { checked: boolean; onChange: () => void })[] }[];
  iconOnly?: boolean;
}) {
  const Icon = { filter: Filter, group: Layers, columns: SlidersHorizontal }[icon];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className={iconOnly ? "w-9 px-0" : "px-2"} aria-label={label} title={iconOnly ? label : undefined}>
          <Icon className={cn("h-4 w-4", !iconOnly && "mr-1.5")} aria-hidden />{!iconOnly && label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={iconOnly ? "end" : "start"} className="max-h-[60vh] min-w-48 overflow-y-auto">
        {sections.map(({ title, items }, i) => (
          <div key={title ?? i}>
            {i > 0 && <DropdownMenuSeparator />}
            {title && <DropdownMenuLabel>{title}</DropdownMenuLabel>}
            {items.map((item) => (
              <DropdownMenuCheckboxItem key={item.key} checked={item.checked} onCheckedChange={item.onChange} onSelect={(event) => event.preventDefault()}>
                {item.label}
              </DropdownMenuCheckboxItem>
            ))}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const PAGE_SIZES = [10, 25, 50, 100];

/** "1-25 / 5,297" with arrows. Click the numbers to jump to a page or change how many rows a page has. */
export function Pager({ start, end, total, page, pageCount, pageSize, onPage, onPageSize, className }: {
  start: number;
  end: number;
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
  onPage: (page: number) => void;
  onPageSize: (pageSize: number) => void;
  className?: string;
}) {
  const jump = (text: string) => {
    const asked = Math.min(Math.max(1, parseInt(text, 10) || page), pageCount);
    if (asked !== page) onPage(asked);
    return String(asked);
  };

  return (
    <div className={cn("flex items-center text-sm text-muted-foreground", className)}>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2 font-normal tabular-nums" title="Go to a page, or change the rows on each page">
            {(start + 1).toLocaleString()}-{end.toLocaleString()} / {total.toLocaleString()}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="table-page">Page (1 to {pageCount.toLocaleString()})</Label>
            <Input id="table-page" key={page} defaultValue={page} inputMode="numeric" className="h-9 w-20 text-right tabular-nums"
              onBlur={(event) => { event.target.value = jump(event.target.value); }}
              onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="table-page-size">Rows on each page</Label>
            <Select value={String(pageSize)} onValueChange={(size) => onPageSize(Number(size))}>
              <SelectTrigger id="table-page-size" className="h-9 w-20"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[...new Set([...PAGE_SIZES, pageSize])].sort((a, b) => a - b).map((size) => <SelectItem key={size} value={String(size)}>{size}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </PopoverContent>
      </Popover>
      <Button variant="ghost" size="icon" className="h-9 w-9" disabled={page === 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Button>
      <Button variant="ghost" size="icon" className="h-9 w-9" disabled={page === pageCount} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Button>
    </div>
  );
}

/** Takes the place of the search box while rows are ticked. */
export function SelectionBar({ count, onClear, children }: { count: number; onClear: () => void; children: ReactNode }) {
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-2">
      <span className="inline-flex h-9 items-center rounded-md bg-accent pl-3 text-sm font-medium text-accent-foreground">
        {count.toLocaleString()} selected
        <Button variant="ghost" size="icon" className="ml-1 h-9 w-9" onClick={onClear} aria-label="Clear the selection"><X className="h-4 w-4" /></Button>
      </span>
      {children}
    </div>
  );
}
