import { staffHeaders } from "@/lib/actions/staff-activity";
import { LMS_API_URL } from "@/lib/config";

/** Only for staff with the user level Admin; the server checks it. */
export const deleteStudentPayment = async (id: string): Promise<void> => {
  const response = await fetch(`${LMS_API_URL}/student-payments-new/${encodeURIComponent(id)}/`, { method: "DELETE", headers: staffHeaders() });
  if (response.ok) return;
  const body = await response.json().catch(() => null);
  throw new Error(body?.error || "The payment was not deleted. Try again.");
};
