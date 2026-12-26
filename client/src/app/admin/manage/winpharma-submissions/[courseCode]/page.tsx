"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, CheckCircle, Clock, Inbox, RefreshCcw, RotateCw, type LucideIcon } from "lucide-react";
import { DataTable, PageHeader, StatCard, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { getBatches } from "@/lib/actions/courses";
import { getAllWinPharmaSubmissionsAdmin, getWinpharmaCommonReasons, getWinPharmaLevelsByCourse } from "@/lib/actions/games";
import type { WinPharmaSubmission } from "@/lib/types";
import { submittedAt } from "@/lib/winpharma";

const minute = (time?: string | null) => (time ? <span className="whitespace-nowrap">{time.slice(0, 16)}</span> : "-");
const isRecorrection = (row: WinPharmaSubmission) => row.grade_status === "Re-Correction" || Number(row.recorrection_count) > 0;
/** 0 for pending, 1 for a special case, 2 for graded work. */
const gradingGroup = (row: WinPharmaSubmission) => {
  const index = ["pending", "sp-pending"].indexOf((row.grade_status ?? "").trim().toLowerCase());
  return index < 0 ? 2 : index;
};

/** Work to grade first, the oldest at the top. Then graded work, the latest at the top. */
const inGradingOrder = (a: WinPharmaSubmission, b: WinPharmaSubmission) => {
  const groupA = gradingGroup(a);
  const groupB = gradingGroup(b);
  if (groupA !== groupB) return groupA - groupB;
  if (groupA < 2) return (a.date_time ?? "") < (b.date_time ?? "") ? -1 : 1;
  return (a.update_at || a.date_time || "") > (b.update_at || b.date_time || "") ? -1 : 1;
};

const STATS: { label: string; icon: LucideIcon; filters: Record<string, string> }[] = [
  { label: "All", icon: Inbox, filters: {} },
  { label: "Pending", icon: Clock, filters: { status: "Pending" } },
  { label: "Sp-Pending", icon: AlertCircle, filters: { status: "Sp-Pending" } },
  { label: "Re-Correction", icon: RefreshCcw, filters: { recorrection: "yes" } },
  { label: "Completed", icon: CheckCircle, filters: { status: "Completed" } },
  { label: "Try Again", icon: RotateCw, filters: { status: "Try Again" } },
];

export default function WinPharmaBatchSubmissionsPage() {
  const { courseCode } = useParams<{ courseCode: string }>();
  const router = useRouter();
  /** The filters of the number that was clicked. A new object each time, so that a click always applies them. */
  const [shown, setShown] = useState<{ filters: Record<string, string>; clicks: number }>({ filters: {}, clicks: 0 });

  const batches = useQuery({ queryKey: ["adminBatches"], queryFn: getBatches });
  const reasons = useQuery({ queryKey: ["winpharmaCommonReasons"], queryFn: getWinpharmaCommonReasons });
  const submissions = useQuery({
    queryKey: ["adminWinPharmaSubmissions", courseCode],
    queryFn: () => getAllWinPharmaSubmissionsAdmin(courseCode),
  });
  const empty = submissions.data?.length === 0;
  const levels = useQuery({
    queryKey: ["winPharmaLevels", courseCode],
    queryFn: () => getWinPharmaLevelsByCourse(courseCode),
    enabled: empty,
  });

  const rows = useMemo(() => submissions.data && [...submissions.data].sort(inGradingOrder), [submissions.data]);
  const counts = useMemo(() => {
    const result: Record<string, number> = { All: rows?.length ?? 0, "Re-Correction": 0 };
    rows?.forEach((row) => {
      if (row.grade_status !== "Re-Correction") result[row.grade_status] = (result[row.grade_status] ?? 0) + 1;
      if (isRecorrection(row)) result["Re-Correction"] += 1;
    });
    return result;
  }, [rows]);

  const columns = useMemo((): DataTableColumn<WinPharmaSubmission>[] => {
    const reasonById = new Map(reasons.data?.map((item) => [String(item.id), item.reason]));
    const reasonText = (row: WinPharmaSubmission) =>
      (row.reason ?? "").split(",").map((part) => reasonById.get(part.trim()) ?? part.trim()).filter(Boolean).join(", ");
    const hrefOf = (row: WinPharmaSubmission) => `/admin/manage/winpharma-submissions/${encodeURIComponent(courseCode)}/grade/${row.submission_id}`;

    return [
      { key: "id", header: "#", cell: (row) => <span className="text-muted-foreground">{row.submission_id}</span>, sortValue: (row) => Number(row.submission_id) },
      { key: "student", header: "Index number", cell: (row) => <Link href={hrefOf(row)} className="font-medium hover:underline">{row.index_number}</Link>, sortValue: (row) => row.index_number },
      { key: "task", header: "Task", cell: (row) => <span className="md:whitespace-nowrap">{row.resource_title || "-"}</span>, sortValue: (row) => row.resource_title },
      { key: "submitted", header: "Submitted", cell: (row) => minute(submittedAt(row)), sortValue: submittedAt },
      { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.grade_status} />, sortValue: (row) => row.grade_status },
      { key: "grade", header: "Grade", align: "right", cell: (row) => `${Number(row.grade) || 0}%`, sortValue: (row) => Number(row.grade) || 0 },
      {
        key: "reason", header: "Feedback", optional: "shown",
        cell: (row) => {
          const text = reasonText(row);
          return text ? <div className="line-clamp-2 md:line-clamp-1 md:max-w-32" title={text}>{text}</div> : "-";
        },
      },
      { key: "attempt", header: "Attempt", align: "right", cell: (row) => row.attempt, sortValue: (row) => Number(row.attempt), optional: "hidden" },
      { key: "grader", header: "Checked by", cell: (row) => row.update_by || "-", sortValue: (row) => row.update_by, optional: "shown" },
      { key: "updated", header: "Updated", cell: (row) => minute(row.update_at), sortValue: (row) => row.update_at, optional: "shown" },
    ];
  }, [reasons.data, courseCode]);

  const noLevels = empty && levels.data?.length === 0;

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader
        title={`${courseCode} submissions`}
        description={batches.data?.find((batch) => batch.courseCode === courseCode)?.name}
      />

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 2xl:grid-cols-6">
        {STATS.map(({ label, icon, filters }) => (
          <StatCard key={label} label={label} icon={icon} loading={submissions.isPending}
            value={submissions.data ? (counts[label] ?? 0).toLocaleString() : "-"}
            onClick={() => setShown(({ clicks }) => ({ filters, clicks: clicks + 1 }))} />
        ))}
      </div>

      <DataTable
        key={shown.clicks}
        startFilters={shown.filters}
        rows={rows}
        columns={columns}
        getRowId={(row) => String(row.submission_id)}
        rowAction={(row) => () => router.push(`/admin/manage/winpharma-submissions/${encodeURIComponent(courseCode)}/grade/${row.submission_id}`)}
        loading={submissions.isPending}
        error={submissions.error?.message}
        onRetry={submissions.refetch}
        searchText={(row) => `${row.index_number} ${row.resource_title ?? ""} ${row.submission_id}`}
        searchPlaceholder="Search index number or task"
        filters={[
          { key: "status", label: "Status", value: (row) => row.grade_status, options: ["Pending", "Sp-Pending", "Completed", "Try Again"] },
          { key: "recorrection", label: "Re-correction", value: (row) => (isRecorrection(row) ? "yes" : "no"), options: [{ value: "yes", label: "Re-correction" }] },
        ]}
        saveColumnsAs="winpharma_submissions"
        toolbar={<Button variant="outline" asChild><Link href={`/admin/manage/games/winpharma/levels?courseCode=${encodeURIComponent(courseCode)}`}>Levels</Link></Button>}
        emptyTitle="No submissions yet"
        emptyDescription={noLevels
          ? `${courseCode} has no WinPharma levels, so its students cannot send work. Use Levels to add the first one.`
          : `Work that students of ${courseCode} send shows here.`}
      />
    </div>
  );
}
