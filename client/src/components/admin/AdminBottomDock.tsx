"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gauge, Sparkles, Ticket, LayoutGrid, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { useIsMobile } from "@/hooks/use-mobile";
import { useMobileDetailActive } from '@/contexts/MobileDetailActiveContext';

const APPS_PATH = "/admin/manage";

const navItems = [
  { href: "/admin/dashboard", label: "Dashboard", icon: Gauge },
  { href: "/admin/ai-assistant", label: "AI", icon: Sparkles },
  { href: "/admin/tickets", label: "Tickets", icon: Ticket },
  { href: APPS_PATH, label: "Apps", icon: LayoutGrid },
  { href: "/admin/more", label: "More", icon: MoreHorizontal },
];

export function AdminBottomDock() {
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const { can } = useAdminAccess();
  const { isMobileDetailActive } = useMobileDetailActive();

  // Hide the BottomDock if not on mobile or if a mobile detail view is active
  if (!isMobile || isMobileDetailActive) {
    return null;
  }

  const items = navItems.filter((item) => can(item.href));
  // Every page without its own item, such as Find Student, is opened from Apps
  const current = items.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`))?.href ?? APPS_PATH;

  return (
    <nav aria-label="Main menu" data-bottom-dock className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="flex h-16">
        {items.map(({ href, label, icon: Icon }) => {
          const isActive = href === current;
          return (
            <li key={href} className="min-w-0 flex-1">
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span className={cn("flex h-7 w-14 items-center justify-center rounded-full transition-colors", isActive && "bg-primary/10")}>
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
