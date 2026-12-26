import { format } from "date-fns";
import type { WinPharmaSubmission } from "./types";

/**
 * When the student sent the work, as yyyy-MM-dd HH:mm. The database sets date_time again each time the work is
 * graded, so the time comes from the file name, where the server puts the upload time: name_1791642435_4538.jpg.
 */
export const submittedAt = ({ submission, date_time }: Pick<WinPharmaSubmission, "submission" | "date_time">): string => {
  const seconds = submission?.match(/_(\d{10})_\d{4}\.\w+$/)?.[1];
  return seconds ? format(new Date(Number(seconds) * 1000), "yyyy-MM-dd HH:mm") : (date_time ?? "").slice(0, 16);
};
