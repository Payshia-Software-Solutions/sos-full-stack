"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight, Loader2, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { getStaffAccess, saveStaffAccess, type StaffAccess } from "@/lib/actions/admin-access";
import { ADMIN_PAGES, type AdminPage } from "@/lib/admin-pages";

const STAFF_KEY = ["staff-access"];

const CATEGORIES = Object.entries(
  ADMIN_PAGES.reduce<Record<string, AdminPage[]>>((groups, page) => {
    (groups[page.category] ??= []).push(page);
    return groups;
  }, {})
);

const fullName = (staff: StaffAccess) => `${staff.fname} ${staff.lname}`.trim() || staff.username;

function AccessEditor({ staff, onClose }: { staff: StaffAccess; onClose: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [fullAccess, setFullAccess] = useState(staff.pages === null);
  const [selected, setSelected] = useState(
    () => new Set(ADMIN_PAGES.map((page) => page.href).filter((href) => staff.pages?.includes(href)))
  );
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");

  const save = useMutation({
    mutationFn: () =>
      saveStaffAccess(staff.id, {
        pages: fullAccess ? null : [...selected],
        admin_username: user?.username ?? "",
        admin_password: password,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_KEY });
      toast({ title: "Access saved", description: `${fullName(staff)} will see the change within 5 minutes.` });
      onClose();
    },
  });

  const toggle = (hrefs: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      hrefs.forEach((href) => (on ? next.add(href) : next.delete(href)));
      return next;
    });

  const closeConfirm = () => {
    setConfirming(false);
    setPassword("");
    save.reset();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Back to all users">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="font-headline text-2xl font-semibold">{fullName(staff)}</h1>
            <p className="text-sm text-muted-foreground">{staff.username} · {staff.userlevel}</p>
          </div>
        </div>
        <Button onClick={() => setConfirming(true)}>Save access</Button>
      </div>

      <Card>
        <CardContent className="flex items-center justify-between gap-4 p-4">
          <div>
            <Label htmlFor="full-access" className="text-base">Full access</Label>
            <p className="text-sm text-muted-foreground">
              {fullAccess
                ? "Can open every admin page. Turn off to choose pages."
                : `Can open ${selected.size} of ${ADMIN_PAGES.length} pages, plus the dashboard.`}
            </p>
          </div>
          <Switch id="full-access" checked={fullAccess} onCheckedChange={setFullAccess} />
        </CardContent>
      </Card>

      {!fullAccess && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {CATEGORIES.map(([category, pages]) => {
            const hrefs = pages.map((page) => page.href);
            const count = hrefs.filter((href) => selected.has(href)).length;
            return (
              <Card key={category}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 pb-2">
                  <CardTitle className="text-base">{category}</CardTitle>
                  <Button variant="ghost" size="sm" onClick={() => toggle(hrefs, count < hrefs.length)}>
                    {count < hrefs.length ? "Select all" : "Clear"}
                  </Button>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  {pages.map((page) => (
                    <Label key={page.href} className="flex cursor-pointer items-center gap-3 py-2 font-normal">
                      <Checkbox
                        checked={selected.has(page.href)}
                        onCheckedChange={(checked) => toggle([page.href], checked === true)}
                      />
                      {page.title}
                    </Label>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={confirming} onOpenChange={(open) => !open && closeConfirm()}>
        <DialogContent>
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Save access for {fullName(staff)}</DialogTitle>
              <DialogDescription>
                {fullAccess ? "They will be able to open every admin page." : `They will be able to open ${selected.size} pages and the dashboard.`}
                {" "}Enter your own password to confirm.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="admin-password">Your password</Label>
              <Input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                autoFocus
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              {save.isError && <p className="text-sm text-destructive" role="alert">{save.error.message}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeConfirm}>Cancel</Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save access
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function UserAccessPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const { data: staff, isError, error, refetch } = useQuery({ queryKey: STAFF_KEY, queryFn: getStaffAccess });

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (staff ?? []).filter((s) => `${fullName(s)} ${s.username} ${s.userlevel}`.toLowerCase().includes(term));
  }, [staff, search]);

  const editing = staff?.find((s) => s.id === editingId);
  if (editing) {
    return (
      <div className="p-4 pb-20 md:p-8">
        <AccessEditor key={editing.id} staff={editing} onClose={() => setEditingId(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <header>
        <h1 className="font-headline text-3xl font-semibold">User Access</h1>
        <p className="text-muted-foreground">Choose which admin pages each staff user can open.</p>
      </header>

      {isError && !staff ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-destructive" role="alert">
          {error.message}
          <Button variant="outline" size="sm" onClick={() => refetch()}>Try again</Button>
        </div>
      ) : (
        <>
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              aria-label="Search staff"
              placeholder="Search by name or username"
              className="pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <Card>
            <CardContent className="divide-y p-0">
              {!staff && [0, 1, 2, 3].map((i) => <Skeleton key={i} className="m-4 h-10" />)}
              {visible.map((s) => {
                const isSelf = String(user?.id) === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={isSelf}
                    onClick={() => setEditingId(s.id)}
                    className="flex w-full items-center gap-4 p-4 text-left transition-colors enabled:hover:bg-muted"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{fullName(s)}{isSelf && " (you)"}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {s.username} · {s.userlevel}
                        {s.updated_by && ` · set by ${s.updated_by}`}
                      </p>
                    </div>
                    <Badge variant={s.pages === null ? "secondary" : "outline"} className="shrink-0">
                      {s.pages === null ? "Full access" : `${s.pages.length} of ${ADMIN_PAGES.length} pages`}
                    </Badge>
                    <ChevronRight className={isSelf ? "invisible h-5 w-5" : "h-5 w-5 text-muted-foreground"} />
                  </button>
                );
              })}
              {staff && visible.length === 0 && (
                <p className="p-8 text-center text-sm text-muted-foreground">No staff match &quot;{search}&quot;.</p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
