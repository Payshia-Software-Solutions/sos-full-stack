import { courseJourney, type JourneyCourse } from "@/lib/student-journey";
import type { ApiPaymentRecord, CertificateOrder, ConvocationRegistration } from "@/lib/types";

type Student = {
  number: string; name: string | null; phone: string | null; active: boolean; verified: boolean;
  documents: { status: string; created_at: string; verified_at: string | null } | null;
  /** Day of the newest course payment slip that nobody has checked */
  slip_waiting: string | null;
  courses: { id: string; code: string; enrolled: string; due: number; payments: number; last_paid: string | null }[];
  packs: { course_code: string }[];
  certificates: { course_code: string }[];
  bookings: { batch_codes: string | null }[];
  orders: { batch_codes: string | null }[];
};

/** GET /student-progress/ */
export type ProgressStudents = {
  batches: { code: string; name: string; parent_id: string; parent_name: string | null; criteria: string[]; start_date: string | null }[];
  criteria: { id: string; list_name: string; moq: string | null }[];
  pack_courses: string[];
  students: Student[];
};

/** GET /student-progress/work/. The keys are student numbers, or "number|batch" */
export type ProgressWork = {
  care: Record<string, number>;
  medimind: Record<string, number>;
  hunter: Record<string, number>;
  hunter_pro: Record<string, number>;
  hunter_pro_batches: string[];
  grades: Record<string, number[]>;
  /** First and last day */
  activity: Record<string, [string, string]>;
};

/** GET /student-progress/days/ of one batch: student number => criterion ID => day */
export type DoneDays = Record<string, Record<string, string>>;

/** Where a student can stop, in the order of the journey. The keys are those of the journey steps. */
export const STAGES = [
  { key: "payment", title: "Has to pay" },
  { key: "pack", title: "Waits for the study pack" },
  { key: "learning", title: "Has to finish tests and games" },
  { key: "documents", title: "Documents not verified" },
  { key: "criteria", title: "Other certificate criteria" },
  { key: "request", title: "Ready, has not asked for the certificate" },
  { key: "print", title: "Waits for the certificate" },
  { key: "finished", title: "Finished" },
] as const;
export type StageKey = (typeof STAGES)[number]["key"];
export const stageTitle = (key: string) => STAGES.find((stage) => stage.key === key)?.title ?? key;

/** One student in one batch. */
export type ProgressRow = {
  id: string; number: string; name: string; phone: string; active: boolean;
  code: string; batch: string; enrolled: string;
  stage: StageKey; next: string;
  /** Below 0 when too much was paid */
  due: number;
  /** Tests and games that are not finished */
  left: string[];
  /** What else is not done besides the stage. Students can study while they still have to pay, so a later step can be open too */
  pending: string[];
  idleDays: number | null;
  /** A slip that came after the last payment and was not checked, so the money may be paid already */
  slip: string | null;
  /** The day the certificate was generated. Null when the student is not finished, or when it was not saved */
  finishedOn: string | null;
};

const DUE_PAYMENTS = "6";

/** Names for the pending list. The tests and games are named one by one, and the certificate steps are left out because they always come last. */
const PENDING_STEPS: Record<string, string> = { pack: "Study pack", documents: "Documents" };

/** The score of one criterion, as CcEvaluation works it out. 8 has no score there either. */
const score = (id: string, number: string, code: string, work: ProgressWork) => {
  const key = `${number}|${code}`;
  switch (id) {
    case "1": return work.hunter[number] ?? 0;
    case "2": return work.care[key] ?? 0;
    case "3": case "4": case "5": return work.grades[key]?.[Number(id) - 3] ?? 0;
    case "7": return work.hunter_pro_batches.includes(code) ? work.hunter_pro[number] ?? 0 : 0;
    case "9": return work.medimind[key] ?? 0;
    default: return 0;
  }
};

/** Many numbers were saved without the first 0, and cannot be dialled like that. */
const phoneNumber = (phone: string | null) => (phone?.trim() ?? "").replace(/^[1-9]\d{8}$/, "0$&");

/** Runs the journey of the Find Student page for every student, so both always say the same. */
export const progressRows = ({ batches, criteria, pack_courses, students }: ProgressStudents, work: ProgressWork, today: string): ProgressRow[] => {
  const batchOf = new Map(batches.map((batch) => [batch.code, batch]));
  return students.flatMap((student) => {
    const { number } = student;
    const courses = student.courses.map(({ id, code, enrolled, due }) => {
      const batch = batchOf.get(code);
      return {
        id, course_code: code, created_at: enrolled, studentBalance: due, batch_name: batch?.name ?? code, parent_course_id: batch?.parent_id ?? "",
        criteria_details: criteria.filter((one) => batch?.criteria.includes(String(one.id))).map((one) => {
          const [currentValue, requiredValue] = [String(one.id) === DUE_PAYMENTS ? due : score(String(one.id), number, code, work), Math.trunc(Number(one.moq) || 0)];
          return { ...one, id: String(one.id), evaluation: { currentValue, requiredValue, completed: String(one.id) === DUE_PAYMENTS ? due <= 0 : currentValue >= requiredValue } };
        }),
        deliveryOrders: student.packs.filter((row) => row.course_code === code),
        certificateRecords: student.certificates.filter((row) => row.course_code === code),
      } as unknown as JourneyCourse;
    });
    const records = {
      lead: null, registration: null, slips: [], user_verified: student.verified, pack_courses,
      verification: student.documents && { ...student.documents, verified_by: null, rejection_reason: null },
      activity: student.courses.flatMap(({ code }) => {
        const days = work.activity[`${number}|${code}`];
        return days ? [{ course_code: code, first: days[0], last: days[1] }] : [];
      }),
    };

    return courses.map((course, index): ProgressRow => {
      const left = course.criteria_details.filter((one) => one.id !== DUE_PAYMENTS && !one.evaluation.completed).map((one) => one.list_name);
      const { code, due, payments, last_paid, enrolled } = student.courses[index];
      const { steps, current, next, idleDays } = courseJourney(course, {
        records, courses, today, bookings: student.bookings as ConvocationRegistration[], orders: student.orders as unknown as CertificateOrder[],
        receipts: Array.from({ length: payments }, () => ({ course_code: code, paid_date: last_paid }) as ApiPaymentRecord),
      });
      return {
        id: `${number}|${code}`, number, name: student.name?.trim() || number, phone: phoneNumber(student.phone), active: student.active,
        code, batch: course.batch_name, enrolled: enrolled.slice(0, 10), stage: (current?.key ?? "finished") as StageKey, next, due, idleDays,
        left,
        pending: current ? steps.filter(({ key, state }) => key !== current.key && (state === "open" || state === "todo")).flatMap(({ key }) => (key === "learning" ? left : PENDING_STEPS[key] ?? [])) : [],
        slip: due > 0 && student.slip_waiting && student.slip_waiting > (last_paid ?? "") ? student.slip_waiting : null,
        finishedOn: current ? null : steps.find(({ key }) => key === "print")?.date ?? null,
      };
    });
  });
};

export const totalDue = (rows: ProgressRow[]) => rows.reduce((sum, row) => sum + Math.max(0, row.due), 0);
/** 30 days without anything is a student to call. */
export const IDLE_DAYS = 30;
export const isIdle = (row: ProgressRow) => row.stage !== "finished" && (row.idleDays ?? 0) >= IDLE_DAYS;

export const byStage = (rows: ProgressRow[]) => STAGES.map(({ key, title }) => {
  const here = rows.filter((row) => row.stage === key);
  return { key, title, count: here.length, due: totalDue(here), idle: here.filter(isIdle).length };
});

/** Percent, with one decimal so that a small gain shows. */
export const completionRate = (finished: number, all: number) => (all > 0 ? Math.round((finished / all) * 1000) / 10 : 0);

/** The day of the certificate. Null when not finished, empty when the day was not saved. */
const certificateDay = (row: ProgressRow) => (row.stage === "finished" ? row.finishedOn ?? "" : null);

/** Everything for the certificate is done, with or without a certificate. */
export const metAllCriteria = (row: ProgressRow) => row.left.length === 0 && row.due <= 0;

/** The day the last criterion was met. Null when one is not met. The scores can be newer than the days: then it was met just now, so today. */
export const criteriaDay = (row: ProgressRow, criteria: string[], days: DoneDays, today: string) =>
  !metAllCriteria(row) ? null : criteria.map((id) => days[row.number]?.[id] ?? today).reduce((last, day) => (day > last ? day : last), "");

/** The rate at the end of each month, the last one until today. Of the students who were enrolled by then. */
export const completionByMonth = (rows: ProgressRow[], today: string, months: number, dayOf: (row: ProgressRow) => string | null = certificateDay) => {
  const students = rows.map((row) => ({ enrolled: row.enrolled.slice(0, 7), done: dayOf(row)?.slice(0, 7) ?? null }));
  return Array.from({ length: months }, (_, i) => {
    const [year, month] = today.split("-").map(Number);
    const key = new Date(Date.UTC(year, month - months + i, 1)).toISOString().slice(0, 7);
    const enrolled = students.filter((one) => one.enrolled <= key);
    // Without a day it is not known when, so it counts in every month
    const finished = enrolled.filter(({ done }) => done !== null && done <= key).length;
    return { month: key, finished, students: enrolled.length, rate: completionRate(finished, enrolled.length) };
  });
};

/** The certificate criteria that the student does not meet. None for a finished student, whatever is left. */
export const criteriaLeft = (row: ProgressRow) => (row.stage === "finished" ? [] : [...(row.due > 0 ? ["Due Payments"] : []), ...row.left]);

/** How many students are stuck at each certificate criterion, the biggest first. */
export const stuckAtCriteria = (rows: ProgressRow[]) => {
  const counts = new Map<string, number>();
  rows.flatMap(criteriaLeft).forEach((name) => counts.set(name, (counts.get(name) ?? 0) + 1));
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
};

export const byBatch = (rows: ProgressRow[]) => {
  const groups = new Map<string, ProgressRow[]>();
  rows.forEach((row) => groups.set(row.code, [...(groups.get(row.code) ?? []), row]));
  return [...groups].map(([code, all]) => {
    const stages = byStage(all);
    const worst = stages.filter(({ key }) => key !== "finished").sort((a, b) => b.count - a.count)[0];
    return {
      code, name: all[0].batch, students: all.length, finished: stages.find(({ key }) => key === "finished")!.count,
      idle: all.filter(isIdle).length, due: totalDue(all), owing: all.filter(({ due }) => due > 0).length, worst: worst.count > 0 ? worst : null,
    };
  });
};
export type BatchProgress = ReturnType<typeof byBatch>[number];

/** The completion rate of each batch, in the order they started. Most batches have no saved start date, so the first enrollment stands in for it. */
export const completionByStart = (rows: ProgressRow[], batches: ProgressStudents["batches"]) => {
  const dates = new Map(batches.map(({ code, start_date }) => [code, start_date]));
  const first = new Map<string, string>();
  rows.forEach(({ code, enrolled }) => { if (enrolled < (first.get(code) ?? "9")) first.set(code, enrolled); });
  return byBatch(rows).map(({ code, name, students, finished }) => {
    const saved = dates.get(code);
    return { code, name, students, finished, rate: completionRate(finished, students), start: saved || first.get(code)!, saved: !!saved };
  }).sort((a, b) => a.start.localeCompare(b.start));
};
export type BatchCompletion = ReturnType<typeof completionByStart>[number];

/** The months from one day to another, both counted. At least 1. */
export const monthsBetween = (from: string, to: string) => {
  const [[year, month], [toYear, toMonth]] = [from, to].map((date) => date.split("-").map(Number));
  return Math.max(1, (toYear - year) * 12 + toMonth - month + 1);
};

export const progressLines = (rows: ProgressRow[]): (string | number)[][] => [
  ["Student number", "Name", "Phone", "Batch code", "Batch", "Enrolled", "Now at", "Next", "Balance due (LKR)", "Tests and games left", "Days since the last activity", "Slip not checked", "Account", "Also pending"],
  ...rows.map((row) => [
    row.number, row.name, row.phone, row.code, row.batch, row.enrolled, stageTitle(row.stage), row.next, Number(Math.max(0, row.due).toFixed(2)),
    row.left.join(", "), row.idleDays ?? "", row.slip ?? "", row.active ? "Active" : "Inactive", row.pending.join(", "),
  ]),
];
