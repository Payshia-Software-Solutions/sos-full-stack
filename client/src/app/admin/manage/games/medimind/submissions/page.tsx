"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Download, Trash2 } from "lucide-react";
import { ConfirmDialog, DataTable, PageHeader, RowButton, RowButtons, StatusBadge, type DataTableColumn, type DataTableGrouping } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { deleteMediMindStudentAnswer, getMediMindStudentAnswers } from "@/lib/actions/games";
import { downloadCsv, type CsvColumn } from "@/lib/csv";
import type { MediMindStudentAnswer } from "@/lib/types";

const CSV_COLUMNS: CsvColumn<MediMindStudentAnswer>[] = [
  ["Student ID", (a) => a.created_by],
  ["Level", (a) => a.level_name || "N/A"],
  ["Medicine", (a) => a.medicine_name || "Unknown"],
  ["Question", (a) => a.question],
  ["Answer", (a) => a.answer],
  ["Status", (a) => a.correct_status],
  ["Date", (a) => a.created_at.slice(0, 16)],
];

const GROUPINGS: DataTableGrouping<MediMindStudentAnswer>[] = [
  { key: "student", label: "Student", value: (a) => a.created_by },
  { key: "level", label: "Level", value: (a) => a.level_name },
  { key: "medicine", label: "Medicine", value: (a) => a.medicine_name },
  { key: "status", label: "Result", value: (a) => a.correct_status },
];

export default function StudentSubmissionsPage() {
  const queryClient = useQueryClient();
  const [toDelete, setToDelete] = useState<MediMindStudentAnswer | null>(null);
  const answers = useQuery<MediMindStudentAnswer[]>({ queryKey: ["mediMindStudentAnswers"], queryFn: getMediMindStudentAnswers });

  const newestFirst = useMemo(
    () => answers.data && [...answers.data].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [answers.data]
  );

  const columns: DataTableColumn<MediMindStudentAnswer>[] = [
    { key: "student", header: "Student", cell: (a) => <span className="font-medium">{a.created_by}</span>, sortValue: (a) => a.created_by },
    { key: "level", header: "Level", cell: (a) => a.level_name || "-", sortValue: (a) => a.level_name, optional: "shown" },
    { key: "medicine", header: "Medicine", cell: (a) => a.medicine_name || "-", sortValue: (a) => a.medicine_name },
    { key: "question", header: "Question", cell: (a) => <div className="md:max-w-xs md:truncate" title={a.question}>{a.question}</div>, optional: "shown" },
    { key: "answer", header: "Answer", cell: (a) => <div className="md:max-w-xs md:truncate" title={a.answer}>{a.answer}</div>, optional: "shown" },
    { key: "status", header: "Result", cell: (a) => <StatusBadge status={a.correct_status} tone={a.correct_status === "Correct" ? "success" : "danger"} />, sortValue: (a) => a.correct_status },
    { key: "date", header: "Date", cell: (a) => <span className="whitespace-nowrap">{a.created_at.slice(0, 16)}</span>, sortValue: (a) => a.created_at, optional: "shown" },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (a) => <RowButtons><RowButton label={`Delete answer of ${a.created_by}`} icon={Trash2} destructive onClick={() => setToDelete(a)} /></RowButtons>,
    },
  ];

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="MediMind Submissions" description="Every answer that students gave in the MediMind game." />
      <DataTable
        rows={newestFirst}
        columns={columns}
        getRowId={(a) => String(a.id)}
        saveColumnsAs="medimind-submissions"
        loading={answers.isPending}
        error={answers.error?.message}
        onRetry={answers.refetch}
        searchText={(a) => `${a.created_by} ${a.medicine_name}`}
        searchPlaceholder="Search by student number or medicine"
        filters={[{ key: "status", label: "Result", value: (a) => a.correct_status, options: ["Correct", "Wrong"] }]}
        groupings={GROUPINGS}
        toolbar={(matching) => (
          <Button variant="ghost" size="sm" className="h-9" disabled={matching.length === 0} onClick={() => downloadCsv(`MediMind_Submissions_${format(new Date(), "yyyyMMdd_HHmm")}.csv`, CSV_COLUMNS, matching)}>
            <Download className="mr-2 h-4 w-4" />Export
          </Button>
        )}
        emptyTitle="No submissions yet"
        emptyDescription="Answers show here when students play the game."
      />
      <ConfirmDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this answer?" description={`The answer of ${toDelete?.created_by} for ${toDelete?.medicine_name || "this medicine"} is deleted for good.`}
        confirmLabel="Delete answer" destructive
        onConfirm={async () => {
          await deleteMediMindStudentAnswer(toDelete!.id);
          queryClient.invalidateQueries({ queryKey: ["mediMindStudentAnswers"] });
          toast({ title: "Answer deleted" });
        }} />
    </div>
  );
}
