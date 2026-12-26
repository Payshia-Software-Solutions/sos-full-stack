export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

/** Every status text used on the admin side, by what it means to staff. Add new ones here. */
const STATUSES: Record<StatusTone, string[]> = {
  success: ["approved", "completed", "complete", "delivered", "received", "resolved", "paid", "printed", "verified", "active", "enrolled", "published", "correct"],
  warning: ["pending", "not approved", "sp-pending", "re-correction", "partially paid", "not printed", "follow-up", "snooze", "unverified", "draft"],
  danger: ["rejected", "cancelled", "fail", "failed", "returned", "not paid", "try again", "incorrect"],
  info: ["open", "in progress", "processing", "packed", "generated", "dispatched", "submitted"],
  neutral: ["closed", "inactive", "in-active", "removed", "deleted", "not received"],
};

const TONE_BY_STATUS = new Map(
  (Object.entries(STATUSES) as [StatusTone, string[]][]).flatMap(([tone, names]) => names.map((name) => [name, tone] as const))
);

/** An unknown status is neutral, so it never looks approved or rejected by mistake. */
export const statusTone = (status: string): StatusTone =>
  TONE_BY_STATUS.get(status.trim().toLowerCase().replace(/_/g, " ")) ?? "neutral";
