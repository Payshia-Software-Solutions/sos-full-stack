import type { ReactNode } from "react";
import { FormField, FormSection } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Lead } from "@/lib/actions/leads";
import { LEAD_SOURCES, type LeadValues } from "@/lib/leads";
import { CoursePicker } from "./CoursePicker";

/** The fields of a lead, the same on the create and edit pages. */
export function LeadFields({ values, onChange, assignedPlaceholder = "Staff username", children }: {
  values: LeadValues;
  onChange: (values: LeadValues) => void;
  assignedPlaceholder?: string;
  /** More fields for the inquiry section. */
  children?: ReactNode;
}) {
  const set = (change: Partial<LeadValues>) => onChange({ ...values, ...change });

  return (
    <>
      <FormSection title="Contact" description="Who asked, and how to reach them.">
        <FormField id="lead-name" label="Full name" required wide>
          <Input id="lead-name" required maxLength={255} value={values.full_name} onChange={(e) => set({ full_name: e.target.value })} />
        </FormField>
        <FormField id="lead-phone" label="Phone or WhatsApp">
          <Input id="lead-phone" type="tel" maxLength={20} placeholder="0771234567" value={values.phone_number} onChange={(e) => set({ phone_number: e.target.value })} />
        </FormField>
        <FormField id="lead-email" label="Email">
          <Input id="lead-email" type="email" maxLength={255} placeholder="name@example.com" value={values.email} onChange={(e) => set({ email: e.target.value })} />
        </FormField>
      </FormSection>

      <FormSection title="Inquiry" description="What they asked about, and who follows it up.">
        <FormField id="lead-course" label="Course or batch" wide>
          <CoursePicker id="lead-course" value={values.course_id} onChange={(course_id) => set({ course_id })} />
        </FormField>
        <FormField id="lead-source" label="Came from">
          <Select value={values.source} onValueChange={(source) => set({ source: source as Lead["source"] })}>
            <SelectTrigger id="lead-source"><SelectValue /></SelectTrigger>
            <SelectContent>
              {LEAD_SOURCES.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        </FormField>
        <FormField id="lead-assigned" label="Assigned to">
          <Input id="lead-assigned" maxLength={255} placeholder={assignedPlaceholder} value={values.assigned_to} onChange={(e) => set({ assigned_to: e.target.value })} />
        </FormField>
        {children}
        <FormField id="lead-notes" label="Notes" wide>
          <Textarea id="lead-notes" placeholder="Questions asked, preferred schedule, budget" value={values.notes} onChange={(e) => set({ notes: e.target.value })} />
        </FormField>
      </FormSection>
    </>
  );
}
