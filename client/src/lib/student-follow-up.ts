import { STAGES, type ProgressRow, type StageKey } from "@/lib/student-progress";

export const CALL_RESULTS = {
  promised: "Promised to do it",
  no_answer: "No answer",
  call_back: "Asked to call later",
  stopped: "Does not want to go on",
  wrong_number: "Wrong number",
} as const;
export type CallResult = keyof typeof CALL_RESULTS;

export type FollowUpCall = { id: string; staff_name: string; result: CallResult; note: string; call_back: string | null; created_at: string };
export type Assignment = {
  id: string; number: string; code: string; staff_id: string; staff_name: string; assigned_at: string; ended_at: string | null;
  /** Where the student was, and what was due, when the staff member got them and when it ended */
  stage_start: StageKey; due_start: number; stage_end: StageKey | null; due_end: number | null;
  /** The newest first */
  calls: FollowUpCall[];
};
/** GET /student-follow-up/ */
export type FollowUp = { can_assign: boolean; staff: { id: string; name: string; can_open: boolean }[]; assignments: Assignment[] };
export type NewCall = { result: CallResult; note: string; call_back: string | null };

export const TASKS = { today: "Call today", new: "Not called yet", later: "Call later", called: "Called", finished: "Finished" } as const;
export type Task = keyof typeof TASKS;
export const TASK_TONES = { today: "danger", new: "warning", later: "info", called: "neutral", finished: "success" } as const satisfies Record<Task, string>;
const TASK_ORDER = Object.keys(TASKS) as Task[];

export type FollowUpRow = ProgressRow & { assignment: Assignment; lastCall?: FollowUpCall; task: Task; moved: boolean; collected: number };

/** A student who was not called for this long after the assignment is left waiting. */
export const WAIT_DAYS = 7;
const place = (stage: StageKey) => STAGES.findIndex(({ key }) => key === stage);

/** What happened since the assignment, from the real records. An assignment that ended stops counting on that day. */
export const outcome = (assignment: Assignment, now?: Pick<ProgressRow, "stage" | "due">) => {
  const stage = assignment.ended_at ? assignment.stage_end ?? assignment.stage_start : now?.stage ?? assignment.stage_start;
  const due = assignment.ended_at ? assignment.due_end ?? assignment.due_start : now?.due ?? assignment.due_start;
  return {
    moved: place(stage) > place(assignment.stage_start),
    finished: stage === "finished" && assignment.stage_start !== "finished",
    collected: Math.max(0, Math.max(0, assignment.due_start) - Math.max(0, due)),
  };
};

const taskOf = (row: ProgressRow, today: string, last?: FollowUpCall): Task => {
  if (row.stage === "finished") return "finished";
  if (!last) return "new";
  if (!last.call_back) return "called";
  return last.call_back <= today ? "today" : "later";
};

/** The students who are assigned now, those to call first at the top. */
export const followUpRows = (rows: ProgressRow[], assignments: Assignment[], today: string): FollowUpRow[] => {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return assignments.filter(({ ended_at }) => !ended_at).flatMap((assignment) => {
    const row = byId.get(`${assignment.number}|${assignment.code}`);
    if (!row) return [];
    const lastCall = assignment.calls[0];
    const { moved, collected } = outcome(assignment, row);
    return [{ ...row, assignment, lastCall, task: taskOf(row, today, lastCall), moved, collected }];
  }).sort((a, b) => TASK_ORDER.indexOf(a.task) - TASK_ORDER.indexOf(b.task) || (a.lastCall?.call_back ?? "").localeCompare(b.lastCall?.call_back ?? "") || b.due - a.due);
};

/** The next student who needs a call, in the order of the list. After the last one it starts again. */
export const nextToCall = (rows: FollowUpRow[], id: string) => {
  const at = rows.findIndex(({ assignment }) => assignment.id === id);
  return [...rows.slice(at + 1), ...rows.slice(0, Math.max(0, at))].find(({ task }) => task === "today" || task === "new");
};

export const isWaiting = ({ task, assignment }: FollowUpRow, today: string) =>
  task === "new" && Date.parse(today) - Date.parse(assignment.assigned_at.slice(0, 10)) >= WAIT_DAYS * 86_400_000;

/** One line for each staff member, with the work of ended assignments too. */
export const byStaff = (assignments: Assignment[], rows: FollowUpRow[], today: string) => {
  const current = new Map(rows.map((row) => [row.assignment.id, row]));
  const staff = new Map<string, { id: string; name: string; now: number; all: number; calls: number; called: number; waiting: number; moved: number; finished: number; collected: number }>();
  assignments.forEach((assignment) => {
    const row = current.get(assignment.id);
    const one = staff.get(assignment.staff_id) ?? { id: assignment.staff_id, name: assignment.staff_name, now: 0, all: 0, calls: 0, called: 0, waiting: 0, moved: 0, finished: 0, collected: 0 };
    const result = outcome(assignment, row);
    one.all++;
    one.now += assignment.ended_at ? 0 : 1;
    one.calls += assignment.calls.length;
    one.called += assignment.calls.length > 0 ? 1 : 0;
    one.waiting += row && isWaiting(row, today) ? 1 : 0;
    one.moved += result.moved ? 1 : 0;
    one.finished += result.finished ? 1 : 0;
    one.collected += result.collected;
    staff.set(one.id, one);
  });
  return [...staff.values()].sort((a, b) => b.now - a.now);
};
export type StaffProgress = ReturnType<typeof byStaff>[number];
