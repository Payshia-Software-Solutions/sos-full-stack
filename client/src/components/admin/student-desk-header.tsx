"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, LifeBuoy, Settings, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { getLeadStats } from "@/lib/actions/leads";
import { getAdminTickets } from "@/lib/actions/tickets";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "tickets", label: "Tickets", href: "/admin/tickets", icon: LifeBuoy },
  { key: "leads", label: "Leads", href: "/admin/manage/leads", icon: UserPlus },
  { key: "performance", label: "Staff performance", href: "/admin/tickets/performance", icon: BarChart3 },
] as const;

/** The header and tabs shared by the tickets, leads and staff performance pages. */
export function StudentDeskHeader({ activeTab }: {
  activeTab: (typeof TABS)[number]["key"];
  onTicketCreated?: () => void;
}) {
  const { data: leadStats } = useQuery({ queryKey: ["leadStats"], queryFn: getLeadStats, staleTime: 30000 });
  const { data: tickets = [] } = useQuery({ queryKey: ["admin-tickets"], queryFn: getAdminTickets, staleTime: 30000 });

  const waiting: Partial<Record<(typeof TABS)[number]["key"], number>> = {
    tickets: tickets.filter(({ status }) => status === "Open" || status === "In Progress").length,
    leads: leadStats?.follow_up_count,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Support Desk"
        description="Tickets from students, and inquiries from people who want to join."
        actions={
          <>
            <Button variant="outline" asChild><Link href="/admin/tickets/categories"><Settings className="mr-2 h-4 w-4" />Categories</Link></Button>
            <Button variant="outline" asChild><Link href="/admin/tickets/create"><LifeBuoy className="mr-2 h-4 w-4" />Log Ticket</Link></Button>
            <Button asChild><Link href="/admin/manage/leads/create"><UserPlus className="mr-2 h-4 w-4" />New Lead</Link></Button>
          </>
        }
      />
      <nav aria-label="Support desk" className="no-scrollbar flex gap-1 overflow-x-auto border-b">
        {TABS.map(({ key, label, href, icon: Icon }) => {
          const isActive = key === activeTab;
          return (
            <Link key={key} href={href} aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium",
                isActive ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
              )}>
              <Icon className="h-4 w-4 max-sm:hidden" aria-hidden />
              {label}
              {!!waiting[key] && <span className="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums text-foreground">{waiting[key]}</span>}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
