"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, LayoutDashboard, LayoutGrid, Search } from "lucide-react";
import { AdminThemeToggle } from "@/components/admin/AdminThemeToggle";
import { Button } from "@/components/ui/button";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useMobileDetailActive } from "@/contexts/MobileDetailActiveContext";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { useIsMobile } from "@/hooks/use-mobile";
import { findAdminLocation, subPageLabel, visibleApps, type AdminApp } from "@/lib/admin-apps";
import { recordPageVisit } from "@/lib/admin-page-visits";

const MENU_TITLES: Record<string, string> = {
  "/admin/dashboard": "Dashboard",
  "/admin/more": "More",
};

function Breadcrumbs({ pathname, apps }: { pathname: string; apps: AdminApp[] }) {
  const location = findAdminLocation(pathname);
  const app = apps.find((a) => a.name === location?.app.name);
  const subPage = location && subPageLabel(pathname, location.page);
  const current = "truncate font-medium text-foreground";
  const separator = <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />;

  if (pathname === "/admin/manage") return <span className={current}>Apps</span>;

  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
      <Link href="/admin/manage" className="-ml-1 flex shrink-0 items-center gap-1.5 rounded px-1 hover:text-foreground">
        <LayoutGrid className="h-4 w-4" />
        <span className="hidden sm:inline">Apps</span>
        <span className="sr-only sm:hidden">Apps</span>
      </Link>
      {!location && MENU_TITLES[pathname] && <>{separator}<span className={current}>{MENU_TITLES[pathname]}</span></>}
      {location && app && (
        <>
          {separator}
          <DropdownMenu>
            <DropdownMenuTrigger className="flex shrink-0 items-center gap-1 rounded px-1 hover:text-foreground">
              {app.name}
              <ChevronDown className="h-3.5 w-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-[70vh] overflow-y-auto">
              {app.pages.map((page) => (
                <DropdownMenuItem key={page.href} asChild>
                  <Link href={page.href} className={page.href === location.page.href ? "font-semibold text-primary" : undefined}>
                    {page.title}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
      {location && (
        <>
          {separator}
          {subPage ? (
            <>
              <Link href={location.page.href} className="truncate hover:text-foreground">{location.page.title}</Link>
              {separator}
              <span className="shrink-0 font-medium text-foreground" aria-current="page">{subPage}</span>
            </>
          ) : (
            <span className={current} aria-current="page">{location.page.title}</span>
          )}
        </>
      )}
    </nav>
  );
}

function PageSearch({ apps }: { apps: AdminApp[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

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

  const goTo = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <>
      <Button variant="outline" className="h-9 shrink-0 gap-2 px-3 font-normal text-muted-foreground md:w-64 md:justify-start" onClick={() => setOpen(true)} aria-label="Find a page">
        <Search className="h-4 w-4" />
        <span className="hidden md:inline">Find a page</span>
        <kbd className="ml-auto hidden rounded border bg-muted px-1.5 text-xs md:inline">Ctrl K</kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <DialogTitle className="sr-only">Find a page</DialogTitle>
        <CommandInput placeholder="Type a page name, such as payments or KYC" />
        <CommandList>
          <CommandEmpty>No page matches.</CommandEmpty>
          <CommandGroup heading="General">
            <CommandItem value="Dashboard" onSelect={() => goTo("/admin/dashboard")}>
              <LayoutDashboard className="mr-2 text-muted-foreground" />Dashboard
            </CommandItem>
          </CommandGroup>
          {apps.map((app) => (
            <CommandGroup key={app.name} heading={app.name}>
              {app.pages.map((page) => (
                <CommandItem
                  key={page.href}
                  value={page.title}
                  keywords={[app.name, page.description]}
                  onSelect={() => goTo(page.href)}
                >
                  <app.icon className="mr-2 text-muted-foreground" />
                  {page.title}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </>
  );
}

export function AdminTopbar() {
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const { isMobileDetailActive } = useMobileDetailActive();
  const { access, can } = useAdminAccess();
  const apps = useMemo(() => visibleApps(can), [can]);

  const pageHref = findAdminLocation(pathname)?.page.href;
  const allowed = !!access && !!pageHref && can(pageHref);
  useEffect(() => {
    if (allowed) recordPageVisit(pageHref);
  }, [allowed, pageHref]);

  if (isMobile && isMobileDetailActive) return null;

  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b bg-card px-4 md:h-16 md:px-8">
      <Breadcrumbs pathname={pathname} apps={apps} />
      <div className="flex shrink-0 items-center gap-2 md:gap-3">
        <PageSearch apps={apps} />
        <AdminThemeToggle />
      </div>
    </div>
  );
}
