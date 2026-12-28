import { describe, expect, it } from "vitest";
import { byBatch, byStage, completionByMonth, completionByStart, completionRate, criteriaDay, isIdle, metAllCriteria, monthsBetween, progressLines, progressRows, stuckAtCriteria, totalDue, type ProgressStudents, type ProgressWork } from "./student-progress";

const work: ProgressWork = {
  care: { "PA1|C1": 20 }, medimind: {}, hunter: {}, hunter_pro: { PA1: 900 }, hunter_pro_batches: [], grades: { "PA1|C1": [50, 49.9, 0] }, activity: { "PA1|C1": ["2026-01-05", "2026-01-20"] },
};
const base = { active: true, verified: true, documents: null, slip_waiting: null, packs: [], certificates: [], bookings: [], orders: [] };
const enrolled = { id: "1", code: "C1", enrolled: "2026-01-01 10:00:00", due: 0, payments: 1, last_paid: "2026-01-02" };
const data = (students: Partial<ProgressStudents["students"][number]>[], criteria = ["2", "3", "4", "6"]): ProgressStudents => ({
  batches: [{ code: "C1", name: "Batch 1", parent_id: "1", parent_name: "Pharmacy", criteria, start_date: null }],
  criteria: [["2", "Ceylon Pharmacy", "20"], ["3", "Test 01", "50"], ["4", "Test 02", "50"], ["6", "Due Payments", "0"], ["7", "Hunter Pro", "500"]].map(([id, list_name, moq]) => ({ id, list_name, moq })),
  pack_courses: [],
  students: students.map((one, i) => ({ number: `PA${i + 1}`, name: `Student ${i + 1}`, phone: "0711111111", courses: [enrolled], ...base, ...one })),
});
const rows = (...args: Parameters<typeof data>) => progressRows(data(...args), work, "2026-03-01");

describe("progressRows", () => {
  it("names the tests that are left, by the pass mark", () => {
    expect(rows([{}])[0]).toMatchObject({ stage: "learning", left: ["Test 02"], idleDays: 40, due: 0 });
  });

  it("puts a paid student with all work done at the certificate", () => {
    expect(rows([{}], ["2", "3", "6"])[0].stage).toBe("request");
    expect(rows([{ verified: false }], ["2", "3", "6"])[0].stage).toBe("documents");
  });

  it("lists what else is pending while the student still has to pay", () => {
    const owes = { verified: false, courses: [{ ...enrolled, due: 9000 }] };
    expect(rows([owes])[0]).toMatchObject({ stage: "payment", pending: ["Test 02", "Documents"] });
    expect(rows([{}])[0]).toMatchObject({ stage: "learning", pending: [] });
  });

  it("puts back the first 0 of a phone number", () => {
    expect(["787489786", " 0711111111 ", null, "94711111111"].map((phone) => rows([{ phone }])[0].phone)).toEqual(["0787489786", "0711111111", "", "94711111111"]);
  });

  it("does not count Hunter Pro in a batch without medicines", () => {
    expect(rows([{}], ["7"])[0].left).toEqual(["Hunter Pro"]);
  });

  it("shows a slip only when it is newer than the last payment and money is due", () => {
    const due = [{ ...enrolled, due: 500 }];
    expect(rows([{ slip_waiting: "2026-02-01", courses: due }])[0]).toMatchObject({ stage: "payment", slip: "2026-02-01" });
    expect(rows([{ slip_waiting: "2026-01-01", courses: due }])[0].slip).toBeNull();
    expect(rows([{ slip_waiting: "2026-02-01" }])[0].slip).toBeNull();
  });
});

describe("the totals", () => {
  const all = rows([{}, { courses: [{ ...enrolled, due: 1000 }] }, { courses: [{ ...enrolled, due: -300 }] }]);

  it("does not take money that was paid too much from what others owe", () => {
    expect(totalDue(all)).toBe(1000);
  });

  it("counts every student once", () => {
    expect(byStage(all).reduce((sum, { count }) => sum + count, 0)).toBe(3);
    expect(byBatch(all)).toMatchObject([{ code: "C1", students: 3, finished: 0, owing: 1, due: 1000, worst: { key: "learning", count: 2 } }]);
    expect(all.filter(isIdle)).toHaveLength(3);
  });

  it("counts the students who are not finished at every criterion they do not meet", () => {
    const list = [...all, { ...all[1], stage: "finished" as const }];
    expect(stuckAtCriteria(list)).toEqual([{ name: "Test 02", count: 3 }, { name: "Ceylon Pharmacy", count: 2 }, { name: "Test 01", count: 2 }, { name: "Due Payments", count: 1 }]);
  });

  it("works out the completion rate of each month", () => {
    const one = { ...all[0], stage: "finished" as const };
    const list = [{ ...one, finishedOn: "2026-02-10" }, { ...one, finishedOn: null }, all[1], { ...all[1], enrolled: "2026-03-01" }];
    expect(completionByMonth(list, "2026-03-15", 3).map(({ month, finished, students }) => [month, finished, students])).toEqual([["2026-01", 1, 3], ["2026-02", 2, 3], ["2026-03", 2, 4]]);
    expect(completionByMonth(list, "2026-01-31", 2)[0].month).toBe("2025-12");
    expect([completionRate(2072, 9625), completionRate(0, 0)]).toEqual([21.5, 0]);
  });

  it("orders the batches by start date, or by the first enrollment when none is saved", () => {
    const two = { ...all[0], code: "C2", enrolled: "2025-11-01", stage: "finished" as const };
    const batch = data([{}]).batches[0];
    const order = (start_date: string | null) => completionByStart([...all, two], [batch, { ...batch, code: "C2", start_date }]).map(({ code, start, saved, rate }) => [code, start, saved, rate]);
    expect(order(null)).toEqual([["C2", "2025-11-01", false, 100], ["C1", "2026-01-01", false, 0]]);
    expect(order("2026-02-01")).toEqual([["C1", "2026-01-01", false, 0], ["C2", "2026-02-01", true, 100]]);
  });

  it("takes the day of the last criterion as the day the work was done", () => {
    const done = { ...all[0], left: [], due: 0 };
    const days = { PA1: { "2": "2026-01-20", "3": "2026-02-05", "6": "2026-01-02" } };
    expect([done, all[0], { ...done, due: 5 }, { ...done, stage: "finished" as const }].map(metAllCriteria)).toEqual([true, false, false, true]);
    expect(criteriaDay(done, ["2", "3", "6"], days, "2026-03-15")).toBe("2026-02-05");
    expect(criteriaDay(done, ["2", "3", "4"], days, "2026-03-15")).toBe("2026-03-15");
    expect([criteriaDay(all[0], ["2"], days, "2026-03-15"), criteriaDay({ ...done, due: 5 }, ["2"], days, "2026-03-15")]).toEqual([null, null]);
    expect(completionByMonth([done, all[0]], "2026-03-15", 3, (row) => criteriaDay(row, ["2", "3"], days, "2026-03-15")).map(({ finished }) => finished)).toEqual([0, 1, 1]);
  });

  it("counts the months since the start", () => {
    expect([monthsBetween("2025-07-25", "2026-12-27"), monthsBetween("2026-12-21", "2026-12-27"), monthsBetween("2027-02-01", "2026-12-27")]).toEqual([18, 1, 1]);
  });

  it("writes one line for each student", () => {
    expect(progressLines(all)).toHaveLength(4);
    expect(progressLines(all)[2]).toContain("Has to pay");
  });
});
