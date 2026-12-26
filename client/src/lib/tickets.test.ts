import { describe, it, expect } from 'vitest';
import type { Ticket } from './types';
import { compareTickets, priorityRank, ticketAge, ticketsByStaff, ticketStatus, workload } from './tickets';

describe('tickets', () => {
  it('names both finished statuses the same', () => {
    expect(ticketStatus('Closed')).toEqual(ticketStatus('Resolved'));
    expect(ticketStatus('Snooze').label).toBe('Waiting');
  });
  it('puts open work first, then the newest', () => {
    const ticket = (id: string, status: string, createdAt: string) => ({ id, status, createdAt }) as Ticket;
    const sorted = [ticket('1', 'Closed', '2026-12-09'), ticket('2', 'Open', '2026-12-01'), ticket('3', 'Snooze', '2026-12-05')].sort(compareTickets);
    expect(sorted.map((t) => t.id)).toEqual(['3', '2', '1']);
  });
  it('ranks High above Low and unknown last', () => {
    expect(['Low', 'x', 'High'].sort((a, b) => priorityRank(a) - priorityRank(b))).toEqual(['High', 'Low', 'x']);
  });
  it('shows a short age, then the date', () => {
    const now = new Date(2026, 11, 26, 12, 0, 0);
    expect(ticketAge('2026-12-26 11:55:00', now)).toBe('5m ago');
    expect(ticketAge('2026-12-24 11:00:00', now)).toBe('2d ago');
    expect(ticketAge('2026-10-14 11:00:00', now)).toBe('2026-10-14');
    expect(ticketAge(undefined, now)).toBe('-');
  });
});

describe("ticketsByStaff", () => {
  const staff = [{ id: "1", username: "Nimal", name: "Nimal P" }, { id: "2", username: "kamal", name: "Kamal S" }, { id: "3", username: "x", name: "nimal" }] as any[];
  const ticket = (assignedTo: string | undefined, status: string, more = {}) => ({ assignedTo, status, priority: "Low", ...more }) as any;

  it("matches by username, name or id, and counts the work", () => {
    const rows = ticketsByStaff(staff, [
      ticket("nimal", "Open", { priority: "High" }), ticket("KAMAL S", "Closed", { rating: 4 }), ticket("2", "Resolved", { rating: 5 }),
      ticket("kamal", "Snooze"), ticket(undefined, "Open"), ticket("gone", "Open"),
    ]);
    expect(rows.map((r) => [r.staff.id, r.tickets.length, r.active, r.resolved, r.urgent, r.rate, r.rating])).toEqual([
      ["2", 3, 1, 2, 0, 67, 4.5], ["1", 1, 1, 0, 1, 0, null], ["3", 0, 0, 0, 0, null, null],
    ]);
  });

  it("names the workload", () => {
    expect([0, 1, 4, 9].map((n) => workload(n).label)).toEqual(["Available", "Balanced", "Moderate", "Heavy"]);
  });
});
