import { describe, expect, it } from "vitest";
import type { ApiPaymentRecord, CertificateOrder, ConvocationRegistration } from "./types";
import { accountSteps, courseJourney, receiptsOfOtherBatches, type JourneyCourse, type JourneyRecords } from "./student-journey";

const records: JourneyRecords = { lead: null, registration: null, slips: [], verification: null, user_verified: false, activity: [], pack_courses: ["CPCC1"] };
const criterion = (id: string, list_name: string, completed: boolean) => ({ id, list_name, moq: "50", evaluation: { completed, currentValue: 0, requiredValue: 50 } });
const course = (changes: Partial<JourneyCourse> = {}): JourneyCourse => ({
  id: "1", course_code: "CPCC1", batch_name: "Batch 1", parent_course_name: "Pharmacy", parent_course_id: "1", created_at: "2026-01-10 08:00:00",
  assignment_grades: { assignments: [], average_grade: "0" }, deliveryOrders: [], certificateRecords: [], studentBalance: 0,
  certificate_eligibility: false, criteria_details: [criterion("3", "Test 01", false), criterion("6", "Due Payments", true)], ...changes,
});
const receipt = { course_code: "CPCC1", paid_date: "2026-01-20", created_by: "Admin" } as ApiPaymentRecord;
const pack = { id: "1", delivery_id: "1", tracking_number: "T1", order_date: "2026-01-21", send_date: "2026-01-22", current_status: "3", delivery_title: "Study Pack", active_status: "Delivered", order_recived_status: "Not Received" } as const;
const booking = { registration_id: "1", reference_number: "R1", batch_codes: "CPCC2, CPCC1", course_id: "2,1", registered_at: "2026-05-01", registration_status: "pending", payment_status: "paid" } as ConvocationRegistration;

const journey = (one: JourneyCourse, more: Partial<Parameters<typeof courseJourney>[1]> = {}) =>
  courseJourney(one, { records, courses: [one], receipts: [receipt], bookings: [], orders: [], today: "2026-02-01", ...more });
const step = (result: ReturnType<typeof journey>, key: string) => result.steps.find((one) => one.key === key)!;

describe("accountSteps", () => {
  it("guesses nothing when there are no records", () => {
    expect(accountSteps(records).map(({ state, date }) => [state, date])).toEqual(Array(4).fill(["missing", undefined]));
  });

  it("tells a day that was not saved from a step that was not done", () => {
    const steps = accountSteps({
      ...records,
      registration: { id: "7", created_at: "2025-01-01 10:00:00", selected_course: "Pharmacy", batch_preference: null, status: "Approved", activated_by: "Admin", activated_at: null },
      slips: [{ id: "1", paid_amount: "1000", paid_date: null, created_at: "2025-01-02", status: "Pending" }],
    });
    expect(steps[1]).toMatchObject({ state: "done", date: "2025-01-01" });
    expect(steps[2]).toMatchObject({ state: "open", detail: "LKR 1,000. The slip is still marked Pending" });
    expect(steps[3]).toMatchObject({ state: "done", date: null, by: "Admin" });
  });
});

describe("courseJourney", () => {
  it("asks for the payment first", () => {
    const result = journey(course({ studentBalance: 1500 }));
    expect([result.current?.key, result.next, result.idleDays]).toEqual(["payment", "Collect LKR 1,500", 12]);
  });

  it("shows a paid student who has no study pack", () => {
    const result = journey(course());
    expect([result.current?.key, result.next]).toEqual(["pack", "Order the study pack"]);
    expect(journey(course({ deliveryOrders: [{ ...pack, delivery_title: "Certificate Only" }] })).current?.key).toBe("pack");
    expect(journey(course({ deliveryOrders: [{ ...pack, current_status: "4" }] })).current?.key).toBe("pack");
  });

  it("does not wait for a pack in a batch that has none", () => {
    expect(journey(course(), { records: { ...records, pack_courses: [] } }).current?.key).toBe("learning");
  });

  it("goes on to learning when the pack was sent", () => {
    const result = journey(course({ deliveryOrders: [pack] }));
    expect(result.current?.key).toBe("learning");
    expect(result.next).toBe("The student has to finish: Test 01");
    expect(step(result, "pack")).toMatchObject({ state: "done", date: "2026-01-22" });
  });

  it("finds a student who is ready but did not ask for the certificate", () => {
    const result = journey(course({ deliveryOrders: [pack], criteria_details: [criterion("3", "Test 01", true)] }), {
      records: { ...records, verification: { status: "approved", created_at: "2026-01-25", verified_by: "Admin 1", verified_at: "2026-01-26", rejection_reason: null } },
    });
    expect(result.current?.key).toBe("request");
    expect(step(result, "criteria")).toMatchObject({ state: "done", date: null });
  });

  it("needs no documents when the account is marked as verified", () => {
    const ready = course({ deliveryOrders: [pack], criteria_details: [criterion("3", "Test 01", true)] });
    expect(journey(ready).current?.key).toBe("documents");
    expect(journey(ready, { records: { ...records, user_verified: true } }).current?.key).toBe("request");
  });

  it("matches a booking by its batches", () => {
    const done = { criteria_details: [criterion("3", "Test 01", true)] };
    const result = journey(course(done), { bookings: [booking] });
    expect([result.current?.key, result.next]).toEqual(["print", "Generate the certificate"]);
    expect(step(result, "pack").state).toBe("missing");
    expect(step(journey(course({ ...done, course_code: "CPCC11" }), { bookings: [booking] }), "request").state).toBe("todo");
  });

  it("uses the parent course of an old booking only when it can be one batch", () => {
    const old = { ...booking, batch_codes: null };
    const one = course();
    expect(step(journey(one, { bookings: [old] }), "request").state).toBe("done");
    expect(step(journey(one, { bookings: [old], courses: [one, course({ course_code: "CPCC5" })] }), "request").state).toBe("todo");
  });

  it("ends when the certificate has a number, and still shows money that is due", () => {
    const record = { id: "1", certificate_id: "C1", print_date: "2026-01-30", print_status: "0", type: "Certificate", course_code: "CPCC1", parent_course_id: "1" };
    const made = journey(course({ criteria_details: [criterion("3", "Test 01", true)], certificateRecords: [record] }), { bookings: [booking] });
    expect([made.current, made.next, step(made, "print").detail]).toEqual([undefined, "Nothing is left to do", "Certificate C1, generated, not marked as printed. Handing it over is not recorded"]);
    const printed = journey(course({ studentBalance: 500, certificateRecords: [{ ...record, print_status: "1" }] }));
    expect([printed.current, printed.next, printed.idleDays]).toEqual([undefined, "Collect LKR 500", null]);
    const order = { id: "9", batch_codes: "CPCC1", course_code: "1", created_at: "2026-01-29", is_active: "1", certificate_status: "Completed" } as unknown as CertificateOrder;
    expect(journey(course(), { orders: [order] }).current).toBeUndefined();
  });
});

it("finds the receipts of a batch the student left", () => {
  const receipts = [{ id: "1", course_code: "CPCC17" }, { id: "2", course_code: "cpcc35 " }, { id: "3", course_code: null }];
  expect(receiptsOfOtherBatches(receipts, [{ course_code: "CPCC35" }]).map(({ id }) => id)).toEqual(["1", "3"]);
});
