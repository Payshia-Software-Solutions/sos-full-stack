"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { findAdminPage } from "@/lib/admin-pages";

/** Renders an admin page only once the user's access is known and includes it. */
export function AdminPageGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { access, can, isError, error, refetch } = useAdminAccess();

  if (!access) {
    if (!isError) {
      return (
        <div className="flex flex-1 items-center justify-center gap-2 p-8 text-muted-foreground" role="status">
          <Loader2 className="h-5 w-5 animate-spin" />
          Checking your access…
        </div>
      );
    }
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center" role="alert">
        <h1 className="text-xl font-semibold">Could not check your access</h1>
        <p className="text-sm text-muted-foreground">{error?.message}</p>
        <Button variant="outline" onClick={() => refetch()}>Try again</Button>
      </div>
    );
  }

  if (!can(pathname)) {
    const title = findAdminPage(pathname)?.title;
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center" role="alert">
        <Lock className="h-8 w-8 text-muted-foreground" />
        <h1 className="text-xl font-semibold">You do not have access to {title ?? "this page"}</h1>
        <p className="text-sm text-muted-foreground">Ask an Admin to add it for you in User Access.</p>
        <Button asChild variant="outline"><Link href="/admin/dashboard">Go to dashboard</Link></Button>
      </div>
    );
  }

  return <>{children}</>;
}
