import type { Lead } from "@/lib/actions/leads";
import type { StatusTone } from "@/components/admin/ui/status";

export type LeadStage = { value: string; label: string; tone: StatusTone };

/** The steps staff move a lead through, in order. */
export const LEAD_STAGES: LeadStage[] = [
  { value: "Received", label: "New inquiry", tone: "info" },
  { value: "Course Info Provided", label: "Info provided", tone: "info" },
  { value: "Follow-up", label: "Follow-up", tone: "warning" },
  { value: "Registration Link Sent", label: "Reg link sent", tone: "info" },
  { value: "Enrolled", label: "Enrolled (won)", tone: "success" },
  { value: "Lost", label: "Lost", tone: "danger" },
];

/** Older statuses that mean the same as a stage. */
const OLD_NAMES: Record<string, string> = { "Lead Received": "Received", "Course Started": "Enrolled", Closed: "Lost" };

export const leadStage = (status: string): LeadStage => {
  const stage = LEAD_STAGES.find(({ value }) => value === (OLD_NAMES[status] ?? status));
  if (stage) return stage;
  if (status === "Registration Completed" || status === "Payment Verified") {
    return { value: status, label: "Paid / pending LMS", tone: "info" };
  }
  return { value: status, label: status, tone: "neutral" };
};

export const LEAD_SOURCES: { value: Lead["source"]; label: string }[] = [
  { value: "WhatsApp", label: "WhatsApp" },
  { value: "Call", label: "Phone call" },
  { value: "Facebook", label: "Facebook" },
  { value: "Website", label: "Website" },
  { value: "Email", label: "Email" },
  { value: "Other", label: "Other" },
];

export const sourceLabel = (source: string) => LEAD_SOURCES.find(({ value }) => value === source)?.label ?? source;

/** A WhatsApp chat link with the message filled in, or null when the phone number is too short to be real. */
export const whatsAppUrl = (phone: string | null, message: string): string | null => {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `94${digits.slice(1)}`;
  return digits.length < 9 ? null : `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
};

/** The fields that staff type in, as text. An empty course means a general inquiry. */
export type LeadValues = {
  full_name: string;
  phone_number: string;
  email: string;
  source: Lead["source"];
  course_id: string;
  assigned_to: string;
  notes: string;
};

export const EMPTY_LEAD: LeadValues = {
  full_name: "", phone_number: "", email: "", source: "WhatsApp", course_id: "", assigned_to: "", notes: "",
};

export const leadToValues = (lead: Lead): LeadValues => ({
  full_name: lead.full_name,
  phone_number: lead.phone_number ?? "",
  email: lead.email ?? "",
  source: lead.source,
  course_id: lead.course_id && lead.course_id !== "general" ? lead.course_id : "",
  assigned_to: lead.assigned_to ?? "",
  notes: lead.notes ?? "",
});

export const valuesToLead = (values: LeadValues) => ({
  full_name: values.full_name.trim(),
  phone_number: values.phone_number.trim() || null,
  email: values.email.trim() || null,
  source: values.source,
  course_id: values.course_id || null,
  assigned_to: values.assigned_to.trim() || null,
  notes: values.notes.trim() || null,
});

/**
 * The whole record to send when a lead is saved. The server clears every field that is left out,
 * so the ones this form does not show are sent back as they were.
 */
export const leadUpdate = (lead: Lead, values: LeadValues, status: string) => ({
  student_number: lead.student_number ?? null,
  student_type: lead.student_type,
  requirement_type: lead.requirement_type ?? null,
  course_completed: lead.course_completed ?? null,
  issue_type: lead.issue_type ?? null,
  assigned_department: lead.assigned_department ?? null,
  ...valuesToLead(values),
  status,
});
