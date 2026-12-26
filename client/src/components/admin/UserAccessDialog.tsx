"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { FormDialog, FormField } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { StaffAccess } from "@/lib/actions/admin-access";
import { ADMIN_PAGES, type AdminPage } from "@/lib/admin-pages";

const CATEGORIES = Object.entries(
  ADMIN_PAGES.reduce<Record<string, AdminPage[]>>((groups, page) => {
    (groups[page.category] ??= []).push(page);
    return groups;
  }, {})
);

/** Chooses the admin pages that one staff user can open. null means every page. */
export function UserAccessDialog({ staff, name, onClose, onSave }: {
  staff: StaffAccess;
  name: string;
  onClose: () => void;
  onSave: (pages: string[] | null, password: string) => Promise<unknown>;
}) {
  const [fullAccess, setFullAccess] = useState(staff.pages === null);
  const [selected, setSelected] = useState(
    () => new Set(ADMIN_PAGES.map((page) => page.href).filter((href) => staff.pages?.includes(href)))
  );
  const [search, setSearch] = useState("");
  const [password, setPassword] = useState("");

  const toggle = (hrefs: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      hrefs.forEach((href) => (on ? next.add(href) : next.delete(href)));
      return next;
    });

  const term = search.trim().toLowerCase();
  const shown = CATEGORIES
    .map(([category, pages]) => ({ category, pages: pages.filter((page) => `${page.title} ${category}`.toLowerCase().includes(term)) }))
    .filter(({ pages }) => pages.length > 0);

  return (
    <FormDialog open onOpenChange={(open) => !open && onClose()} size="lg"
      title={`Access of ${name}`} description={`${staff.username} · ${staff.userlevel}`}
      submitLabel="Save access"
      onSubmit={() => onSave(fullAccess ? null : [...selected], password)}
    >
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
          <div>
            <Label htmlFor="full-access">Full access</Label>
            <p className="text-sm text-muted-foreground">
              {fullAccess
                ? "Can open every admin page. Turn off to choose pages."
                : `Can open ${selected.size} of ${ADMIN_PAGES.length} pages, plus the dashboard.`}
            </p>
          </div>
          <Switch id="full-access" checked={fullAccess} onCheckedChange={setFullAccess} />
        </div>

        {!fullAccess && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden />
              <Input aria-label="Find a page to choose" placeholder="Find a page" autoComplete="off" className="pl-9" value={search}
                onChange={(event) => setSearch(event.target.value)}
                // Enter here must not save the form
                onKeyDown={(event) => event.key === "Enter" && event.preventDefault()} />
            </div>
            {shown.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No page matches &quot;{search.trim()}&quot;.</p>}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map(({ category, pages }) => {
                const hrefs = pages.map((page) => page.href);
                const count = hrefs.filter((href) => selected.has(href)).length;
                const all = count === hrefs.length;
                return (
                  <section key={category} aria-label={category} className="rounded-lg border p-3">
                    <div className="flex items-center justify-between gap-2 pb-1">
                      <h3 className="text-sm font-semibold">{category} <span className="font-normal tabular-nums text-muted-foreground">{count} of {hrefs.length}</span></h3>
                      <Button type="button" variant="ghost" size="sm" className="h-7 px-2" aria-label={`${all ? "Clear" : "Select all"}: ${category}`} onClick={() => toggle(hrefs, !all)}>
                        {all ? "Clear" : "Select all"}
                      </Button>
                    </div>
                    {pages.map((page) => (
                      <Label key={page.href} className="flex cursor-pointer items-center gap-3 rounded py-1.5 font-normal">
                        <Checkbox checked={selected.has(page.href)} onCheckedChange={(checked) => toggle([page.href], checked === true)} />
                        {page.title}
                      </Label>
                    ))}
                  </section>
                );
              })}
            </div>
          </div>
        )}

        <FormField id="admin-password" label="Your password" required hint="Your own password, to confirm this change.">
          <Input id="admin-password" type="password" required autoComplete="current-password" className="sm:max-w-sm" value={password} onChange={(event) => setPassword(event.target.value)} />
        </FormField>
      </div>
    </FormDialog>
  );
}
