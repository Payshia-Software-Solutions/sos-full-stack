"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { DataTable, PageHeader, type DataTableColumn } from "@/components/admin/ui";
import { getBatches } from "@/lib/actions/courses";
import { getWinPharmaLevels } from "@/lib/actions/games";
import type { Batch } from "@/lib/types";

type Row = Batch & { levels: number | null };

const batchNumber = (code: string) => parseInt(code.replace(/\D/g, "")) || 0;
const hrefOf = (row: Row) => `/admin/manage/winpharma-submissions/${encodeURIComponent(row.courseCode)}`;

const COLUMNS: DataTableColumn<Row>[] = [
  { key: "code", header: "Batch", cell: (row) => <Link href={hrefOf(row)} className="font-medium hover:underline">{row.courseCode}</Link>, sortValue: (row) => row.courseCode },
  { key: "name", header: "Name", cell: (row) => row.name, sortValue: (row) => row.name },
  { key: "levels", header: "Levels", align: "right", cell: (row) => row.levels ?? "-", sortValue: (row) => row.levels },
];

export default function WinPharmaSubmissionBatchesPage() {
  const router = useRouter();
  const batches = useQuery({ queryKey: ["adminBatches"], queryFn: getBatches });
  const levels = useQuery({ queryKey: ["winPharmaLevels"], queryFn: getWinPharmaLevels });

  /** Newest batch first. */
  const rows = useMemo(() => {
    const counts = new Map<string, number>();
    levels.data?.forEach((level) => counts.set(level.course_code, (counts.get(level.course_code) ?? 0) + 1));
    return batches.data
      ?.map((batch): Row => ({ ...batch, levels: levels.data ? counts.get(batch.courseCode) ?? 0 : null }))
      .sort((a, b) => batchNumber(b.courseCode) - batchNumber(a.courseCode));
  }, [batches.data, levels.data]);

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="WinPharma Submissions" description="Open a batch to grade the work its students sent." />
      <DataTable
        rows={rows}
        columns={COLUMNS}
        getRowId={(row) => row.courseCode}
        rowAction={(row) => () => router.push(hrefOf(row))}
        loading={batches.isPending}
        error={batches.error?.message}
        onRetry={batches.refetch}
        searchText={(row) => `${row.courseCode} ${row.name}`}
        searchPlaceholder="Search batches"
        filters={levels.data ? [{
          key: "levels", label: "WinPharma levels", value: (row) => (row.levels ? "yes" : "no"),
          options: [{ value: "yes", label: "Has levels" }, { value: "no", label: "No levels" }],
        }] : []}
        emptyTitle="No batches yet"
      />
    </div>
  );
}
