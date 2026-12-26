"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, LayoutGrid } from "lucide-react";
import { AdminThemeToggle } from "@/components/admin/AdminThemeToggle";
import { Calculator } from "@/components/admin/Calculator";
import { DashboardClock } from "@/components/admin/dashboard/DashboardClock";
import { PageSearch } from "@/components/admin/PageSearch";
import { SnowToggle } from "@/components/snow/SnowToggle";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useMobileDetailActive } from "@/contexts/MobileDetailActiveContext";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { useIsMobile } from "@/hooks/use-mobile";
import { findAdminLocation, findOpenApp, subPageLabel, visibleApps, type AdminApp } from "@/lib/admin-apps";
import { recordPageVisit } from "@/lib/admin-page-visits";

const MENU_TITLES: Record<string, string> = {
  "/admin/dashboard": "Dashboard",
  "/admin/more": "More",
};

function Breadcrumbs({ pathname, apps }: { pathname: string; apps: AdminApp[] }) {
  const location = findAdminLocation(pathname);
  const openApp = findOpenApp(apps, pathname, useSearchParams().get("app"));
  const app = apps.find((a) => a.name === location?.app.name);
  const subPage = location && subPageLabel(pathname, location.page);
  const current = "truncate font-medium text-foreground";
  const separator = <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />;

  if (pathname === "/admin/manage" && !openApp) return <span className={current}>Apps</span>;
  if (location?.app.standalone) return <span className={current}>{location.page.title}</span>;

  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
      <Link href="/admin/manage" className="-ml-1 flex shrink-0 items-center gap-1.5 rounded px-1 hover:text-foreground">
        <LayoutGrid className="h-4 w-4" />
        <span className="hidden sm:inline">Apps</span>
        <span className="sr-only sm:hidden">Apps</span>
      </Link>
      {!location && MENU_TITLES[pathname] && <>{separator}<span className={current}>{MENU_TITLES[pathname]}</span></>}
      {openApp && <>{separator}<span className={current} aria-current="page">{openApp.name}</span></>}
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
        {/* On a narrower screen it is on the dashboard */}
        <div className="mr-2 hidden xl:block"><DashboardClock oneLine /></div>
        <PageSearch apps={apps} />
        <Calculator />
        {/* On a phone it is in the header above */}
        <SnowToggle className="max-md:hidden" />
        <AdminThemeToggle />
      </div>
    </div>
  );
}
