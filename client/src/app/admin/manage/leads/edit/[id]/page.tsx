"use client";

import { use, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, LifeBuoy, MessageCircle, Trash2 } from "lucide-react";
import { LeadFields } from "@/components/admin/leads/LeadFields";
import { LeadHistory } from "@/components/admin/leads/LeadHistory";
import { LeadPageState } from "@/components/admin/leads/LeadPageState";
import { ConfirmDialog, FormField, FormSection, PageHeader, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { addLeadLog, deleteLead, updateLead, type Lead } from "@/lib/actions/leads";
import { LEAD_STAGES, leadStage, leadToValues, leadUpdate, sourceLabel, whatsAppUrl } from "@/lib/leads";

const ACTIVITIES = [
  { value: "Call Completed", label: "Phone call" },
  { value: "Sent WhatsApp", label: "WhatsApp message" },
  { value: "Sent Email", label: "Email" },
  { value: "Follow-up Note", label: "Note" },
];

export default function EditLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <LeadPageState id={id}>{(lead) => <LeadEditor key={id} lead={lead} />}</LeadPageState>;
}

function LeadEditor({ lead }: { lead: Lead }) {
  const id = String(lead.id);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const staffName = user?.name || "Staff";

  const [values, setValues] = useState(() => leadToValues(lead));
  const [activity, setActivity] = useState(ACTIVITIES[0].value);
  const [activityNotes, setActivityNotes] = useState("");
  const [deleting, setDeleting] = useState(false);

  const refreshList = () => {
    queryClient.invalidateQueries({ queryKey: ["leads"] });
    queryClient.invalidateQueries({ queryKey: ["leadStats"] });
  };

  const save = useMutation({
    mutationFn: async ({ status, withActivity }: { status: string; withActivity: boolean }) => {
      await updateLead(id, { ...leadUpdate(lead, values, status), editor_name: staffName });
      if (withActivity && activityNotes.trim()) {
        await addLeadLog(id, { staff_name: staffName, action: activity, notes: activityNotes.trim() });
        setActivityNotes("");
      }
    },
    onSuccess: () => toast({ title: "Lead saved" }),
    onError: (error: Error) => toast({ variant: "destructive", title: "Could not save everything", description: error.message }),
    // Also after an error: the lead may be saved and only the activity not
    onSettled: () => {
      refreshList();
      return queryClient.invalidateQueries({ queryKey: ["lead", id] });
    },
  });

  const saveWith = (status: string, withActivity: boolean) => {
    if (!values.full_name.trim()) {
      toast({ variant: "destructive", title: "Enter the full name" });
      return;
    }
    save.mutate({ status, withActivity });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    saveWith(lead.status, true);
  };

  const remove = async () => {
    await deleteLead(id);
    refreshList();
    toast({ title: "Lead deleted" });
    router.push("/admin/manage/leads");
  };

  const copyRegistrationLink = async () => {
    const query = new URLSearchParams({ lead_id: id, name: values.full_name, course: values.course_id });
    const url = `${window.location.origin}/register?${query}`;
    try {
      // Browsers allow this only on https and localhost
      await navigator.clipboard.writeText(url);
      toast({ title: "Registration link copied" });
    } catch {
      toast({ title: "Copy this registration link", description: <span className="select-all break-all">{url}</span> });
    }
  };

  const stage = leadStage(lead.status);
  const chat = whatsAppUrl(
    values.phone_number,
    `Hello ${values.full_name}, following up on your inquiry with Pharmacollege regarding ${values.course_id || "our courses"}. How can we assist you?`
  );
  const ticketQuery = new URLSearchParams({ student_number: lead.student_number ?? "", name: values.full_name, notes: values.notes });

  return (
    <>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{lead.full_name}<StatusBadge status={stage.label} tone={stage.tone} /></span>}
        description={`Source: ${sourceLabel(lead.source)}. Added ${lead.created_at.slice(0, 10)}`}
        actions={
          <>
            {chat && <Button variant="outline" asChild><a href={chat} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-2 h-4 w-4" />WhatsApp</a></Button>}
            <Button variant="outline" onClick={copyRegistrationLink}><Copy className="mr-2 h-4 w-4" />Registration link</Button>
            <Button variant="outline" asChild><Link href={`/admin/tickets/create?${ticketQuery}`}><LifeBuoy className="mr-2 h-4 w-4" />Move to a ticket</Link></Button>
            <Button variant="destructive" onClick={() => setDeleting(true)}><Trash2 className="mr-2 h-4 w-4" />Delete</Button>
          </>
        }
      />

      <Card className="space-y-3 p-4 md:p-6">
        <div>
          <h2 className="font-semibold">Stage</h2>
          <p className="text-sm text-muted-foreground">Choosing a stage saves it right away, with any changes to the details below.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {LEAD_STAGES.map(({ value, label }) => {
            const isCurrent = stage.value === value;
            return (
              <Button key={value} variant={isCurrent ? "default" : "outline"} aria-pressed={isCurrent}
                disabled={save.isPending} onClick={() => !isCurrent && saveWith(value, false)}>
                {isCurrent && <Check className="mr-2 h-4 w-4" />}{label}
              </Button>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <form onSubmit={submit} className="space-y-6 xl:col-span-2">
          <Card className="p-4 md:p-6">
            <LeadFields values={values} onChange={setValues} />
            <FormSection title="New activity" description="What you just did. It joins the history when you save.">
              <FormField id="activity-type" label="Type">
                <Select value={activity} onValueChange={setActivity}>
                  <SelectTrigger id="activity-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ACTIVITIES.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="activity-notes" label="What happened" hint="Leave empty if there is nothing to add." wide>
                <Textarea id="activity-notes" aria-describedby="activity-notes-message" value={activityNotes} onChange={(e) => setActivityNotes(e.target.value)} />
              </FormField>
            </FormSection>
          </Card>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" asChild><Link href="/admin/manage/leads">Cancel</Link></Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving..." : "Save changes"}</Button>
          </div>
        </form>
        <LeadHistory logs={lead.logs} />
      </div>

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete the lead ${lead.full_name}?`}
        description="Their contact details and notes will be removed. This cannot be undone."
        confirmLabel="Delete lead"
        destructive
        onConfirm={remove}
      />
    </>
  );
}
