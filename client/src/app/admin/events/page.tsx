"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit, Plus, Trash2 } from "lucide-react";
import { eventImageUrl } from "@/components/admin/events/EventForm";
import { ConfirmDialog, DataTable, PageHeader, RowButton, RowButtons, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { LMS_API_URL } from "@/lib/config";

type Event = {
  id: number; title: string; status: string; event_date: string;
  image_url?: string | null; start_time?: string | null; end_time?: string | null; location?: string | null;
};

const editPath = (event: Event) => `/admin/events/${event.id}/edit`;

const eventTime = ({ start_time, end_time }: Event) =>
  (start_time ? start_time.slice(0, 5) : "-") + (end_time ? ` – ${end_time.slice(0, 5)}` : "");

const getEvents = async (): Promise<Event[]> => {
  const data = await (await fetch(`${LMS_API_URL}/api/events`)).json();
  if (!data.success) throw new Error(data.message || "Failed to load events");
  return data.events;
};

const deleteEvent = async (id: number) => {
  const data = await (await fetch(`${LMS_API_URL}/api/events/${id}`, { method: "DELETE" })).json();
  if (!data.success) throw new Error(data.message || "Failed to delete");
};

export default function AdminEventsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [toDelete, setToDelete] = useState<Event | null>(null);
  const events = useQuery({ queryKey: ["adminEvents"], queryFn: getEvents });

  const columns: DataTableColumn<Event>[] = [
    {
      key: "title", header: "Title", sortValue: (event) => event.title,
      cell: (event) => (
        <div className="flex items-center gap-3 max-md:justify-end">
          {event.image_url && <img src={eventImageUrl(event.image_url)} alt="" className="h-8 w-8 shrink-0 rounded object-cover" />}
          <Link href={editPath(event)} className="font-medium hover:text-primary hover:underline">{event.title}</Link>
        </div>
      ),
    },
    {
      key: "date", header: "Event date", sortValue: (event) => event.event_date,
      cell: (event) => <span className="whitespace-nowrap">{event.event_date?.slice(0, 10) || "-"}</span>,
    },
    { key: "time", header: "Time", cell: (event) => <span className="whitespace-nowrap">{eventTime(event)}</span>, optional: "shown" },
    { key: "location", header: "Location", cell: (event) => event.location || "-", sortValue: (event) => event.location, optional: "shown" },
    { key: "status", header: "Status", cell: (event) => <StatusBadge status={event.status} />, sortValue: (event) => event.status },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (event) => (
        <RowButtons>
          <RowButton label={`Edit ${event.title}`} icon={Edit} href={editPath(event)} />
          <RowButton label={`Delete ${event.title}`} icon={Trash2} destructive onClick={() => setToDelete(event)} />
        </RowButtons>
      ),
    },
  ];

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Events" description="Upcoming events shown on the website."
        actions={<Button asChild><Link href="/admin/events/create"><Plus className="mr-2 h-4 w-4" />Create Event</Link></Button>} />
      <DataTable
        rows={events.data}
        columns={columns}
        getRowId={(event) => String(event.id)}
        rowAction={(event) => () => router.push(editPath(event))}
        saveColumnsAs="events"
        loading={events.isPending}
        error={events.error?.message}
        onRetry={events.refetch}
        searchText={(event) => [event.title, event.location].join(" ")}
        searchPlaceholder="Search by title or location"
        groupings={[{ key: "status", label: "Status", value: (event) => event.status }, { key: "month", label: "Month", value: (event) => event.event_date?.slice(0, 7) }]}
        emptyTitle="No events yet"
        emptyDescription="Use Create Event to add the first one."
      />
      <ConfirmDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this event?" description={`"${toDelete?.title}" is removed from the website. This cannot be undone.`}
        confirmLabel="Delete event" destructive
        onConfirm={async () => {
          await deleteEvent(toDelete!.id);
          queryClient.invalidateQueries({ queryKey: ["adminEvents"] });
        }} />
    </div>
  );
}
