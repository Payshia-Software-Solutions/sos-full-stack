"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { EmptyState, FormField, PageHeader, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { getWinPharmaSubmission, getWinPharmaTasks, updateWinPharmaSubmission } from "@/lib/actions/games";
import { staffHeaders } from "@/lib/actions/staff-activity";
import type { WinPharmaSubmission } from "@/lib/types";
import { cn } from "@/lib/utils";
import { submittedAt } from "@/lib/winpharma";
import { ReasonPicker } from "./ReasonPicker";
import { SubmissionFile } from "./SubmissionFile";

/** grade: what the grade becomes when the result is picked. */
const RESULTS: { status: string; label: string; grade?: string }[] = [
  { status: "Completed", label: "Pass", grade: "100" },
  { status: "Try Again", label: "Try again", grade: "0" },
  { status: "Pending", label: "Pending" },
  { status: "Sp-Pending", label: "Special case" },
];

const idsOf = (reason: string) => reason.split(",").map((part) => part.trim()).filter((part) => /^\d+$/.test(part));

function GradeForm({ submission, listHref }: { submission: WinPharmaSubmission; listHref: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const id = submission.submission_id!;
  const oldReason = submission.reason ?? "";
  /** Old records can hold typed text in place of ids. It stays until common reasons are picked. */
  const typedReason = idsOf(oldReason).length === 0 ? oldReason.trim() : "";

  const [status, setStatus] = useState(submission.grade_status);
  const [grade, setGrade] = useState(String(Number(submission.grade) || 0));
  const [reasonIds, setReasonIds] = useState(() => idsOf(oldReason));

  const gradeError = grade.trim() !== "" && Number(grade) >= 0 && Number(grade) <= 100 ? undefined : "Type a number from 0 to 100.";

  const save = useMutation({
    mutationFn: () => {
      const data = new FormData();
      data.append("grade", grade.trim());
      data.append("grade_status", status);
      data.append("reason", reasonIds.join(",") || typedReason);
      data.append("update_by", user?.username || "Admin");
      data.append("update_at", new Date().toISOString().slice(0, 19).replace("T", " "));
      return updateWinPharmaSubmission(id, data, staffHeaders());
    },
    onSuccess: () => {
      toast({ title: "Grade saved", description: `${submission.index_number}: ${status}, ${grade.trim()}%` });
      queryClient.invalidateQueries({ queryKey: ["adminWinPharmaSubmissions"] });
      queryClient.invalidateQueries({ queryKey: ["adminWinPharmaSubmission", String(id)], refetchType: "none" });
      router.push(listHref);
    },
    onError: (error: Error) => toast({ variant: "destructive", title: "The grade was not saved", description: error.message }),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!gradeError && !save.isPending) save.mutate();
  };

  return (
    <Card className="p-4 md:p-6">
      <form onSubmit={submit} className="space-y-6">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Result</legend>
          <div className="grid grid-cols-2 gap-2">
            {RESULTS.map((result) => (
              <label key={result.status} className={cn(
                "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium transition-colors hover:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                status === result.status && "border-primary bg-primary/10"
              )}>
                <input type="radio" name="result" className="accent-primary" checked={status === result.status}
                  onChange={() => {
                    setStatus(result.status);
                    if (result.grade) setGrade(result.grade);
                  }} />
                {result.label}
              </label>
            ))}
          </div>
        </fieldset>

        <FormField id="grade" label="Grade (%)" required error={gradeError}>
          <Input id="grade" type="number" min={0} max={100} step="any" inputMode="decimal" value={grade} onChange={(event) => setGrade(event.target.value)}
            aria-invalid={!!gradeError} aria-describedby={gradeError && "grade-message"} />
          <div className="grid grid-cols-4 gap-2">
            {["100", "80", "50", "0"].map((value) => (
              <Button key={value} type="button" size="sm" variant={grade === value ? "default" : "outline"} aria-pressed={grade === value} onClick={() => setGrade(value)}>
                {value}%
              </Button>
            ))}
          </div>
        </FormField>

        <div className="space-y-2">
          <p className="text-sm font-medium">Feedback</p>
          {typedReason && reasonIds.length === 0 && <p className="rounded-md border bg-muted/50 px-3 py-2 text-sm">{typedReason}</p>}
          <ReasonPicker value={reasonIds} onChange={setReasonIds} />
          <p className="text-sm text-muted-foreground">Students see it when the result is Try again.</p>
        </div>

        <Button type="submit" className="w-full" disabled={!!gradeError || save.isPending}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save grade
        </Button>
      </form>
    </Card>
  );
}

/** The page where one WinPharma submission is graded: the work on the left, the grade on the right. */
export function GradeSubmission({ submissionId }: { submissionId: string }) {
  const { data: submission, error, isPending, refetch } = useQuery({
    queryKey: ["adminWinPharmaSubmission", submissionId],
    queryFn: () => getWinPharmaSubmission(submissionId),
  });
  const levelId = submission ? String(submission.level_id) : "";
  const tasks = useQuery({ queryKey: ["winPharmaTasks", levelId], queryFn: () => getWinPharmaTasks(levelId), enabled: levelId !== "" });
  const task = tasks.data?.find((item) => String(item.resource_id) === String(submission?.resource_id));

  if (isPending) {
    return (
      <div className="space-y-6 p-4 pb-20 md:p-8">
        <Skeleton className="h-16 w-72" />
        <Skeleton className="h-[70vh] w-full" />
      </div>
    );
  }
  if (!submission) {
    return (
      <div className="p-4 pb-20 md:p-8">
        <Card>
          <EmptyState title="Submission not found" description={error?.message ?? `There is no submission ${submissionId}.`}
            action={<Button variant="outline" onClick={() => refetch()}>Try again</Button>} />
        </Card>
      </div>
    );
  }

  const listHref = `/admin/manage/winpharma-submissions/${encodeURIComponent(submission.course_code)}`;
  const details = [submission.course_code, task?.resource_title, `attempt ${submission.attempt}`, `sent ${submittedAt(submission)}`];

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader
        title={submission.index_number}
        description={details.filter(Boolean).join(" · ")}
        actions={
          <>
            <StatusBadge status={submission.grade_status} />
            <Button variant="outline" size="sm" asChild><Link href={`/admin/manage/games/winpharma/levels/${levelId}`}>Tasks of this level</Link></Button>
          </>
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <SubmissionFile name={submission.submission} studentNumber={submission.index_number} />
        {/* Starts again when someone else grades it meanwhile */}
        <GradeForm key={`${submission.submission_id}-${submission.update_at}`} submission={submission} listHref={listHref} />
      </div>
    </div>
  );
}
