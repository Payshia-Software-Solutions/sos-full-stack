"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getLead, type Lead } from "@/lib/actions/leads";

/** Loads one lead and shows the page for it, or why it cannot be shown. */
export function LeadPageState({ id, children }: { id: string; children: (lead: Lead) => ReactNode }) {
  const { data: lead, isPending, refetch } = useQuery({ queryKey: ["lead", id], queryFn: () => getLead(id) });

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      {lead ? children(lead) : isPending ? (
        <>
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-96 w-full" />
        </>
      ) : (
        <Card>
          <EmptyState
            title="Could not open this lead"
            description="It may have been deleted, or the server did not answer."
            action={
              <div className="flex gap-2">
                <Button onClick={() => refetch()}>Try again</Button>
                <Button variant="outline" asChild><Link href="/admin/manage/leads">All leads</Link></Button>
              </div>
            }
          />
        </Card>
      )}
    </div>
  );
}
