import type { StatusTone } from "@/components/admin/ui/status";
import type { StaffMember, Ticket } from "@/lib/types";

/** Finished tickets are saved as Closed. Some old ones say Resolved. */
export const isTicketResolved = (status: string) => status === "Closed" || status === "Resolved";

export const ticketStatus = (status: string): { label: string; tone: StatusTone } => {
  if (isTicketResolved(status)) return { label: "Resolved", tone: "success" };
  if (status === "Open") return { label: "Open", tone: "warning" };
  if (status === "In Progress") return { label: "In Progress", tone: "info" };
  if (status === "Snooze") return { label: "Waiting", tone: "neutral" };
  return { label: status, tone: "neutral" };
};

const PRIORITIES = ["High", "Medium", "Low"];

/** 0 is the most urgent. Unknown priorities come last. */
export const priorityRank = (priority: string) => {
  const rank = PRIORITIES.indexOf(priority);
  return rank === -1 ? PRIORITIES.length : rank;
};

/** Tickets that still need work first, then the newest. */
export const compareTickets = (a: Ticket, b: Ticket) =>
  Number(isTicketResolved(a.status)) - Number(isTicketResolved(b.status))
  || (b.createdAt ?? "").localeCompare(a.createdAt ?? "");

/** "5m ago" up to a week, then the date. */
export const ticketAge = (createdAt: string | undefined, now = new Date()): string => {
  if (!createdAt) return "-";
  const minutes = Math.floor((now.getTime() - new Date(createdAt).getTime()) / 60000);
  if (Number.isNaN(minutes) || minutes >= 7 * 24 * 60) return createdAt.slice(0, 10);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / (24 * 60))}d ago`;
};

export type StaffTickets = {
  staff: StaffMember;
  tickets: Ticket[];
  active: number;
  resolved: number;
  urgent: number;
  /** Percent of the assigned tickets that are resolved. Null with no tickets. */
  rate: number | null;
  /** Average student rating, 1 to 5. Null with no ratings. */
  rating: number | null;
};

/** The tickets of each staff member, most resolved first. A ticket names its staff member by username, full name or id. */
export const ticketsByStaff = (staff: StaffMember[], tickets: Ticket[]): StaffTickets[] => {
  const idOf = new Map<string, string>();
  // The username is set last, so it wins over someone else's equal name or id
  for (const key of ["id", "name", "username"] as const) {
    for (const member of staff) if (member[key]) idOf.set(String(member[key]).toLowerCase(), member.id);
  }
  const assigned = new Map<string, Ticket[]>(staff.map((member) => [member.id, []]));
  for (const ticket of tickets) {
    if (ticket.assignedTo) assigned.get(idOf.get(ticket.assignedTo.toLowerCase()) ?? "")?.push(ticket);
  }
  return staff.map((member) => {
    const own = assigned.get(member.id) ?? [];
    const open = own.filter((t) => !isTicketResolved(t.status));
    const resolved = own.length - open.length;
    const ratings = own.map((t) => Number(t.rating)).filter((r) => r > 0);
    return {
      staff: member,
      tickets: own,
      active: open.length,
      resolved,
      urgent: open.filter((t) => t.priority === "High").length,
      rate: own.length ? Math.round((resolved / own.length) * 100) : null,
      rating: ratings.length ? ratings.reduce((sum, r) => sum + r, 0) / ratings.length : null,
    };
  }).sort((a, b) => b.resolved - a.resolved || (b.rate ?? 0) - (a.rate ?? 0));
};

export const workload = (active: number): { label: string; tone: StatusTone } => {
  if (active > 8) return { label: "Heavy", tone: "danger" };
  if (active > 3) return { label: "Moderate", tone: "warning" };
  if (active > 0) return { label: "Balanced", tone: "success" };
  return { label: "Available", tone: "neutral" };
};
