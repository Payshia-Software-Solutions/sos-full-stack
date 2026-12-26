"use client";

import Link from "next/link";
import { ChevronRight, Download, Home, LogOut, UserCog, type LucideIcon } from "lucide-react";
import { ThemePicker } from "@/components/admin/ThemePicker";
import { PageHeader } from "@/components/admin/ui";
import { usePWAInstall } from "@/components/providers/PWAProvider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { cn } from "@/lib/utils";

/** One line of the list. It opens a page, or does something. */
function Item({ icon: Icon, label, href, onClick, danger = false }: { icon: LucideIcon; label: string; href?: string; onClick?: () => void; danger?: boolean }) {
  const style = cn(
    "flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    danger && "text-destructive dark:text-red-400"
  );
  const icon = <Icon className={cn("h-5 w-5 shrink-0", !danger && "text-muted-foreground")} aria-hidden />;
  return (
    <li>
      {href
        ? <Link href={href} className={style}>{icon}{label}<ChevronRight className="ml-auto h-4 w-4 text-muted-foreground" aria-hidden /></Link>
        : <button type="button" onClick={onClick} className={style}>{icon}{label}</button>}
    </li>
  );
}

/** What does not fit in the menu at the bottom of a phone. Pages are on the Apps page, so they are not listed here. */
export default function AdminMorePage() {
  const { user, logout, isImpersonating } = useAuth();
  const { can } = useAdminAccess();
  const { canInstall, install } = usePWAInstall();

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="More" description="Your account and the theme of the admin panel." />

      <Card className="overflow-hidden">
        {user && (
          <div className="flex items-center gap-4 border-b p-4">
            <Avatar className="h-12 w-12">
              <AvatarImage src={user.avatar} alt="" />
              <AvatarFallback>{user.name?.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="break-words font-semibold">{user.name}</p>
              <p className="break-all text-sm text-muted-foreground">{user.email}</p>
            </div>
          </div>
        )}
        <ul className="divide-y">
          {can("/admin/user-access") && <Item icon={UserCog} label="User Access" href="/admin/user-access" />}
          {!isImpersonating && <Item icon={Home} label="Student View" href="/dashboard" />}
          {canInstall && <Item icon={Download} label="Install App" onClick={() => install()} />}
          <Item icon={LogOut} label="Logout" onClick={() => logout()} danger />
        </ul>
      </Card>

      <Card className="space-y-3 p-4">
        <h2 className="text-sm font-semibold">Theme</h2>
        <ThemePicker />
      </Card>
    </div>
  );
}
