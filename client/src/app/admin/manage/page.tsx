"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Reveal } from "@/components/admin/dashboard/Reveal";
import { Button } from "@/components/ui/button";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { appHref, findOpenApp, listedApps, visibleApps, type AdminApp } from "@/lib/admin-apps";
import { clearPageVisits, readPageVisits } from "@/lib/admin-page-visits";
import type { AdminPage } from "@/lib/admin-pages";
import { cn } from "@/lib/utils";

const FREQUENT_COUNT = 6;

/** Give app to show its icon, where pages of different apps are mixed. */
function PageLink({ page, app }: { page: AdminPage; app?: AdminApp }) {
  return (
    <Link href={page.href} className="group flex h-full items-start gap-3 rounded-lg border bg-card p-4 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {app && <app.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{page.title}</span>
        <span className="block text-sm text-muted-foreground">{page.description}</span>
      </span>
      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden />
    </Link>
  );
}

export default function AdminAppsPage() {
  const { can } = useAdminAccess();
  const [visits, setVisits] = useState<Record<string, number>>({});

  useEffect(() => setVisits(readPageVisits()), []);

  const apps = useMemo(() => listedApps(visibleApps(can)), [can]);
  const openApp = findOpenApp(apps, usePathname(), useSearchParams().get("app"));
  const entries = useMemo(() => apps.flatMap((app) => app.pages.map((page) => ({ app, page }))), [apps]);

  const frequent = entries
    .filter(({ page }) => visits[page.href] > 0)
    .sort((a, b) => visits[b.page.href] - visits[a.page.href])
    .slice(0, FREQUENT_COUNT);

  const resetVisits = () => {
    clearPageVisits();
    setVisits({});
  };

  return (
    <div className="space-y-10 p-4 pb-20 md:p-8">
      <h1 className="font-headline text-3xl font-semibold">Apps</h1>

      {entries.length === 0 && <p className="text-muted-foreground">No pages have been given to you yet. Ask an Admin.</p>}

      <section aria-label="Apps" className="grid grid-cols-4 gap-1 sm:gap-4 xl:grid-cols-8">
        {apps.map((app) => (
          <Link
            key={app.name}
            // A click on the open app closes it
            href={app === openApp ? "/admin/manage" : appHref(app)}
            scroll={false}
            aria-current={app === openApp || undefined}
            className={cn(
              "group flex flex-col items-center gap-3 rounded-lg px-1 py-3 text-center transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-4",
              app === openApp && "bg-muted"
            )}
          >
            <span className={cn(
              "flex h-14 w-14 items-center justify-center rounded-2xl border shadow-sm transition-colors group-hover:border-primary sm:h-20 sm:w-20",
              app === openApp ? "border-primary bg-primary text-primary-foreground" : "bg-card text-primary"
            )}>
              <app.icon className="h-7 w-7 sm:h-9 sm:w-9" strokeWidth={1.5} />
            </span>
            <span>
              <span className="block text-xs font-medium sm:text-base">{app.name}</span>
              <span className="block text-xs text-muted-foreground">{app.pages.length} {app.pages.length === 1 ? "page" : "pages"}</span>
            </span>
          </Link>
        ))}
      </section>

      {openApp && (
        <section key={openApp.name} aria-labelledby="open-app" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 id="open-app" className="text-lg font-semibold">{openApp.name}</h2>
            <Button variant="ghost" size="sm" className="text-muted-foreground" asChild>
              <Link href="/admin/manage" scroll={false}>Show all apps</Link>
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {openApp.pages.map((page) => <Reveal key={page.href}><PageLink page={page} /></Reveal>)}
          </div>
        </section>
      )}

      {!openApp && frequent.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Frequently used</h2>
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={resetVisits}>Reset</Button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {frequent.map(({ app, page }) => <PageLink key={page.href} app={app} page={page} />)}
          </div>
        </section>
      )}

      {!openApp && apps.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">All pages</h2>
          <div className="gap-4 sm:columns-2 lg:columns-3 xl:columns-4 2xl:columns-5">
            {apps.map((app) => (
              <div key={app.name} className="mb-4 break-inside-avoid rounded-lg border bg-card p-4">
                <h3 className="mb-2 flex items-center gap-2 font-medium">
                  <app.icon className="h-5 w-5 text-primary" />
                  {app.name}
                </h3>
                <ul>
                  {app.pages.map((page) => (
                    <li key={page.href}>
                      <Link href={page.href} title={page.description} className="block rounded px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground">
                        {page.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
