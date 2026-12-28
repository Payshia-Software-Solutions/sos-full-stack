import { describe, expect, it } from "vitest";
import { byStaff, followUpRows, isWaiting, nextToCall, outcome, type Assignment, type FollowUpCall } from "./student-follow-up";
import type { ProgressRow } from "./student-progress";

const TODAY = "2026-12-27";
const student = (number: string, changes: Partial<ProgressRow> = {}): ProgressRow => ({
  id: `${number}|C1`, number, name: number, phone: "", active: true, code: "C1", batch: "Batch 1", enrolled: "2026-01-01", stage: "payment", next: "", due: 1000, left: [], pending: [], idleDays: 5, slip: null, finishedOn: null, ...changes,
});
const given = (id: string, number: string, changes: Partial<Assignment> = {}): Assignment => ({
  id, number, code: "C1", staff_id: "5", staff_name: "A", assigned_at: "2026-12-26 10:00:00", ended_at: null, stage_start: "payment", due_start: 1000, stage_end: null, due_end: null, calls: [], ...changes,
});
const call = (call_back: string | null): FollowUpCall => ({ id: "1", staff_name: "A", result: "promised", note: "", call_back, created_at: "2026-12-26 11:00:00" });

describe("outcome", () => {
  it("counts from the records, not from the calls", () => {
    expect(outcome(given("1", "PA1", { calls: [call(null)] }), student("PA1"))).toEqual({ moved: false, finished: false, collected: 0 });
    expect(outcome(given("1", "PA1"), student("PA1", { stage: "learning", due: -50 }))).toEqual({ moved: true, finished: false, collected: 1000 });
    expect(outcome(given("1", "PA1"), student("PA1", { due: 1500 })).collected).toBe(0);
  });

  it("does not give a person what came after they lost the student", () => {
    const ended = given("1", "PA1", { ended_at: "2026-12-27", stage_end: "payment", due_end: 600 });
    expect(outcome(ended, student("PA1", { stage: "finished", due: 0 }))).toEqual({ moved: false, finished: false, collected: 400 });
  });
});

describe("followUpRows", () => {
  it("puts the calls of today first and the finished last", () => {
    const rows = followUpRows(
      ["PA1", "PA2", "PA3", "PA4", "PA5"].map((number) => student(number, number === "PA5" ? { stage: "finished" } : {})),
      [given("5", "PA5"), given("4", "PA4", { calls: [call(null)] }), given("3", "PA3", { calls: [call("2026-12-30")] }), given("2", "PA2"), given("1", "PA1", { calls: [call("2026-12-20"), call("2027-01-01")] }), given("9", "PA2", { ended_at: "2026-12-01" })],
      TODAY,
    );
    expect(["1", "2", "3", "none"].map((id) => nextToCall(rows, id)?.number)).toEqual(["PA2", "PA1", "PA1", "PA1"]);
    expect(nextToCall(rows.slice(0, 1), "1")).toBeUndefined();
    expect(rows.map(({ number, task }) => [number, task])).toEqual([["PA1", "today"], ["PA2", "new"], ["PA3", "later"], ["PA4", "called"], ["PA5", "finished"]]);
  });

  it("finds students who wait a week for the first call", () => {
    const [late, fresh] = followUpRows([student("PA1"), student("PA2")], [given("1", "PA1", { assigned_at: "2026-12-20 23:00:00" }), given("2", "PA2")], TODAY);
    expect([isWaiting(late, TODAY), isWaiting(fresh, TODAY)]).toEqual([true, false]);
  });
});

it("adds up the work of each staff member", () => {
  const assignments = [given("1", "PA1", { calls: [call(null), call(null)] }), given("2", "PA2", { ended_at: "2026-12-27", stage_end: "learning", due_end: 0 }), given("3", "PA2", { staff_id: "6", staff_name: "B", stage_start: "learning", due_start: 0 })];
  const rows = followUpRows([student("PA1"), student("PA2", { stage: "finished", due: 0 })], assignments, TODAY);
  expect(byStaff(assignments, rows, TODAY)).toEqual([
    { id: "5", name: "A", now: 1, all: 2, calls: 2, called: 1, waiting: 0, moved: 1, finished: 0, collected: 1000 },
    { id: "6", name: "B", now: 1, all: 1, calls: 0, called: 0, waiting: 0, moved: 1, finished: 1, collected: 0 },
  ]);
});
