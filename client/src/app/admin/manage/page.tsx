"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { visibleApps, type AdminApp } from "@/lib/admin-apps";
import { clearPageVisits, readPageVisits } from "@/lib/admin-page-visits";
import type { AdminPage } from "@/lib/admin-pages";

const FREQUENT_COUNT = 6;

function PageLink({ page, app }: { page: AdminPage; app: AdminApp }) {
  return (
    <Link href={page.href} className="flex items-start gap-3 rounded-lg border bg-card p-4 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <app.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
      <span className="min-w-0">
        <span className="block font-medium">{page.title}</span>
        <span className="block text-sm text-muted-foreground">{page.description}</span>
      </span>
    </Link>
  );
}

export default function AdminAppsPage() {
  const { can } = useAdminAccess();
  const [visits, setVisits] = useState<Record<string, number>>({});

  useEffect(() => setVisits(readPageVisits()), []);

  const apps = useMemo(() => visibleApps(can), [can]);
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

      <section aria-label="Apps" className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-8">
        {apps.map((app) => (
          <Link
            key={app.name}
            href={app.pages[0].href}
            className="group flex flex-col items-center gap-3 rounded-lg p-4 text-center transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex h-20 w-20 items-center justify-center rounded-2xl border bg-card shadow-sm transition-colors group-hover:border-primary">
              <app.icon className="h-9 w-9 text-primary" strokeWidth={1.5} />
            </span>
            <span>
              <span className="block font-medium">{app.name}</span>
              <span className="block text-xs text-muted-foreground">{app.pages.length} {app.pages.length === 1 ? "page" : "pages"}</span>
            </span>
          </Link>
        ))}
      </section>

      {frequent.length > 0 && (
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

      {apps.length > 0 && (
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
