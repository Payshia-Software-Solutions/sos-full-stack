"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Gauge, LayoutGrid, Search, UserSearch, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Command as CommandPrimitive } from "cmdk";
import type { AdminApp } from "@/lib/admin-apps";
import { markMatches, searchPages, type SearchablePage } from "@/lib/admin-page-search";
import { readPageVisits } from "@/lib/admin-page-visits";

type Entry = SearchablePage & { icon: LucideIcon };

const FREQUENT_COUNT = 5;

const HOME: Entry[] = [
  { href: "/admin/dashboard", title: "Dashboard", description: "Work that is waiting for staff, income and enrollments.", app: "Home", icon: Gauge },
  { href: "/admin/manage", title: "Apps", description: "Every admin page, by app.", app: "Home", icon: LayoutGrid },
];

const Key = ({ children }: { children: string }) => (
  <kbd className="rounded border bg-muted px-1.5 py-0.5 font-sans text-[11px] text-muted-foreground">{children}</kbd>
);

function PageItem({ entry, query, group, showApp, current, onOpen }: {
  entry: Entry;
  query: string;
  /** Makes the value unique: a page can be in two groups */
  group: string;
  showApp: boolean;
  current: boolean;
  onOpen: (href: string) => void;
}) {
  const note = current ? "You are here" : showApp ? entry.app : null;
  return (
    <CommandItem
      value={`${group}:${entry.href}`}
      onSelect={() => onOpen(entry.href)}
      className="group cursor-pointer gap-3 rounded-md px-2 py-2"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground group-aria-selected:bg-primary group-aria-selected:text-primary-foreground">
        <entry.icon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">
          {markMatches(entry.title, query).map(({ text, match }, i) =>
            match ? <mark key={i} className="bg-transparent font-bold text-primary">{text}</mark> : text
          )}
        </span>
        <span className="block truncate text-xs text-muted-foreground">{entry.description}</span>
      </span>
      {note && <span className="shrink-0 text-xs text-muted-foreground">{note}</span>}
    </CommandItem>
  );
}

/** The "Find a page" button of the top bar and its window (Ctrl K). */
export function PageSearch({ apps }: { apps: AdminApp[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [visits, setVisits] = useState<Record<string, number>>({});
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setVisits(readPageVisits());
  }, [open]);

  const groups = useMemo(() => [
    { name: "Home", entries: HOME },
    ...apps.map((app) => ({
      name: app.name,
      entries: app.pages.map(({ href, title, description }): Entry => ({ href, title, description, app: app.name, icon: app.icon })),
    })),
  ], [apps]);
  const all = useMemo(() => groups.flatMap(({ entries }) => entries), [groups]);

  const searching = query.trim() !== "";
  const results = useMemo(() => searchPages(all, query), [all, query]);
  const frequent = all
    .filter(({ href }) => visits[href] > 0 && href !== pathname)
    .sort((a, b) => visits[b.href] - visits[a.href])
    .slice(0, FREQUENT_COUNT);

  const goTo = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const items = (group: string, entries: Entry[], showApp: boolean) => entries.map((entry) => (
    <PageItem key={entry.href} entry={entry} query={query} group={group} showApp={showApp} current={entry.href === pathname} onOpen={goTo} />
  ));

  return (
    <>
      <Button variant="outline" className="h-9 shrink-0 gap-2 px-3 font-normal text-muted-foreground md:w-64 md:justify-start" onClick={() => setOpen(true)} aria-label="Find a page">
        <Search className="h-4 w-4" />
        <span className="hidden md:inline">Find a page</span>
        <kbd className="ml-auto hidden rounded border bg-muted px-1.5 text-xs md:inline">Ctrl K</kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          hideCloseButton
          className="top-[8vh] w-[calc(100%-1.5rem)] max-w-2xl translate-y-0 gap-0 overflow-hidden rounded-lg p-0 shadow-2xl data-[state=closed]:slide-out-to-top-2 data-[state=open]:slide-in-from-top-2"
        >
          <DialogTitle className="sr-only">Find a page</DialogTitle>
          <DialogDescription className="sr-only">Type to search, then choose a page to open it.</DialogDescription>
          <Command shouldFilter={false} loop>
            <div className="flex items-center gap-3 border-b px-4">
              <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
              <CommandPrimitive.Input
                value={query}
                onValueChange={(value) => {
                  setQuery(value);
                  listRef.current?.scrollTo({ top: 0 });
                }}
                placeholder="Find a page, such as payments or KYC"
                className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
              />
              <DialogClose className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Close">
                <Key>Esc</Key>
              </DialogClose>
            </div>
            <CommandList ref={listRef} className="max-h-[min(60vh,32rem)] scroll-py-2 p-1">
              {searching ? (
                results.length > 0 ? (
                  <CommandGroup heading={results.length === 1 ? "1 page" : `${results.length} pages`}>
                    {items("result", results, true)}
                  </CommandGroup>
                ) : (
                  <div className="px-4 py-12 text-center" role="status">
                    <p className="font-medium">No page matches “{query.trim()}”</p>
                    <p className="mt-1 text-sm text-muted-foreground">This finds admin pages only.</p>
                    {all.some(({ href }) => href === "/admin/find-student") && (
                      <Button variant="outline" size="sm" className="mt-4" onClick={() => goTo(`/admin/find-student?q=${encodeURIComponent(query.trim())}`)}>
                        <UserSearch className="mr-2 h-4 w-4" />Find a student with this text
                      </Button>
                    )}
                  </div>
                )
              ) : (
                <>
                  {frequent.length > 0 && <CommandGroup heading="Frequently used">{items("frequent", frequent, true)}</CommandGroup>}
                  {groups.map(({ name, entries }) => (
                    <CommandGroup key={name} heading={name}>{items(name, entries, false)}</CommandGroup>
                  ))}
                </>
              )}
            </CommandList>
            <div className="hidden items-center gap-4 border-t px-4 py-2 text-xs text-muted-foreground md:flex">
              <span className="flex items-center gap-1.5"><Key>↑</Key><Key>↓</Key>Move</span>
              <span className="flex items-center gap-1.5"><Key>Enter</Key>Open</span>
              <span className="ml-auto">{all.length} pages</span>
            </div>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
