import { staffHeaders } from "@/lib/actions/staff-activity";
import { LMS_API_URL } from "@/lib/config";
import type { FollowUp, NewCall } from "@/lib/student-follow-up";
import type { ProgressRow } from "@/lib/student-progress";

export const FOLLOW_UP_KEY = ["student-follow-up"];

const send = async <T>(path: string, problem: string, body?: unknown): Promise<T> => {
  const response = await fetch(`${LMS_API_URL}/student-follow-up/${path}`, body === undefined
    ? { cache: "no-store", headers: staffHeaders() }
    : { method: "POST", headers: { "Content-Type": "application/json", ...staffHeaders() }, body: JSON.stringify(body) });
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) throw new Error(answer?.error || problem);
  return answer;
};

const students = (rows: ProgressRow[]) => rows.map(({ number, code, stage, due }) => ({ number, code, stage, due }));

export const getFollowUp = () => send<FollowUp>("", "The assignments did not load. Try again.");

export const assignStudents = (rows: ProgressRow[], staffIds: string[]) =>
  send<{ assigned: number; kept: number; skipped: { number: string; staff_name: string; code: string }[] }>("assign/", "The students may not be assigned. Refresh the page and look.", { staff_ids: staffIds, students: students(rows) });

export const removeAssignments = (rows: ProgressRow[]) =>
  send<{ removed: number }>("remove/", "The assignments may not have ended. Refresh the page and look.", { students: students(rows) });

export const saveCall = (assignmentId: string, call: NewCall) =>
  send<{ saved: true }>(`${encodeURIComponent(assignmentId)}/calls/`, "The call may not be saved. Refresh the page and look.", call);
