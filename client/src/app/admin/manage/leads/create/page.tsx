"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LifeBuoy } from "lucide-react";
import { LeadFields } from "@/components/admin/leads/LeadFields";
import { FormField, PageHeader } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { createLead } from "@/lib/actions/leads";
import { EMPTY_LEAD, LEAD_STAGES, valuesToLead } from "@/lib/leads";

const FIRST_STAGES = LEAD_STAGES.filter(({ value }) => value !== "Enrolled" && value !== "Lost");

export default function CreateLeadPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [values, setValues] = useState(EMPTY_LEAD);
  const [status, setStatus] = useState("Received");

  const create = useMutation({
    mutationFn: createLead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["leadStats"] });
      toast({ title: "Lead added" });
      router.push("/admin/manage/leads");
    },
    onError: (error: Error) => toast({ variant: "destructive", title: "Could not add the lead", description: error.message }),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const lead = valuesToLead(values);
    if (!lead.full_name) {
      toast({ variant: "destructive", title: "Enter the full name" });
      return;
    }
    create.mutate({
      ...lead,
      student_type: "New",
      status,
      assigned_to: lead.assigned_to ?? user?.username ?? null,
      creator_name: user?.name || "Staff",
    });
  };

  const ticketPath = `/admin/tickets/create?${new URLSearchParams({ name: values.full_name, notes: values.notes })}`;

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader
        title="New Lead"
        description="For people asking about a new course. If a current student needs help, log a ticket."
        actions={<Button variant="outline" asChild><Link href={ticketPath}><LifeBuoy className="mr-2 h-4 w-4" />Log a ticket instead</Link></Button>}
      />

      <form onSubmit={submit} className="space-y-6">
        <Card className="p-4 md:p-6">
          <LeadFields values={values} onChange={setValues} assignedPlaceholder={user?.username || "Staff username"}>
            <FormField id="lead-stage" label="Stage" wide>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger id="lead-stage"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FIRST_STAGES.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
            </FormField>
          </LeadFields>
        </Card>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" asChild><Link href="/admin/manage/leads">Cancel</Link></Button>
          <Button type="submit" disabled={create.isPending}>{create.isPending ? "Adding..." : "Add lead"}</Button>
        </div>
      </form>
    </div>
  );
}
