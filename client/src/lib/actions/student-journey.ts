import { staffHeaders } from "@/lib/actions/staff-activity";
import { LMS_API_URL } from "@/lib/config";
import type { JourneyRecords } from "@/lib/student-journey";

export const getStudentJourney = async (studentNumber: string): Promise<JourneyRecords> => {
  const response = await fetch(`${LMS_API_URL}/student-journey/${encodeURIComponent(studentNumber)}/`, { cache: "no-store", headers: staffHeaders() });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.error || "The journey did not load. Try again.");
  return body;
};
