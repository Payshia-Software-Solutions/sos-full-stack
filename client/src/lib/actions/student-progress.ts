import { staffHeaders } from "@/lib/actions/staff-activity";
import { LMS_API_URL } from "@/lib/config";
import type { DoneDays, ProgressStudents, ProgressWork } from "@/lib/student-progress";

const get = async <T>(path: string): Promise<T> => {
  const response = await fetch(`${LMS_API_URL}/student-progress/${path}`, { cache: "no-store", headers: staffHeaders() });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.error || "The report did not load. Try again.");
  return body;
};

/** The day each student of a batch met each certificate criterion. */
export const getDoneDays = async (batch: string) => (await get<{ days: DoneDays }>(`days/?batch=${encodeURIComponent(batch)}`)).days;

/** Everything of the report, or with assigned only the students of the Student Follow-up page. The parts load side by side, because each one takes many seconds. */
export const getStudentProgress = async (assigned = false): Promise<{ data: ProgressStudents; work: ProgressWork }> => {
  const only = assigned ? "assigned=1" : "";
  const [data, ...parts] = await Promise.all([
    get<ProgressStudents>(`?${only}`),
    ...["care", "medimind", "other"].map((part) => get<Partial<ProgressWork>>(`work/?part=${part}&${only}`)),
  ]);
  return { data, work: Object.assign({}, ...parts) as ProgressWork };
};
