"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Check, CheckCircle, GraduationCap, Hourglass, Package, RefreshCw, X, XCircle } from "lucide-react";
import {
  ConfirmDialog, DataTable, newTableQuery, PageHeader, StatCard, StatusBadge,
  type DataTableColumn, type DataTableFilter,
} from "@/components/admin/ui";
import { PaymentRequestDialog } from "@/components/admin/PaymentRequestDialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getCourses, getPaymentRequestCounts, searchPaymentRequests, updatePaymentRequestStatus } from "@/lib/api";
import type { PaymentRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUSES = ["Pending", "Approved", "Rejected"] as const;
const STATUS_ICONS = { Pending: Hourglass, Approved: CheckCircle, Rejected: XCircle };
const NUMBER_TYPES = [
  { value: "ref_number", label: "Reference number" },
  { value: "student_number", label: "Student number" },
];

const reasonLabel = (reason: string) => {
  const text = reason.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const reasonIcon = (reason: string) =>
  reason === "course" ? BookOpen : reason.startsWith("convocation") ? GraduationCap : Package;

const requests = (count: number) => `${count} ${count === 1 ? "request" : "requests"}`;

type BulkUpdate = { rows: PaymentRequest[]; status: "Approved" | "Rejected"; clear: () => void };

export default function PaymentRequestsPage() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState(() => newTableQuery(25));
  const [managed, setManaged] = useState<PaymentRequest | null>(null);
  const [bulk, setBulk] = useState<BulkUpdate | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);

  const params = {
    ...query.filters,
    search: useDebouncedValue(query.search.trim()),
    sort: query.sort?.key,
    direction: query.sort ? (query.sort.descending ? "desc" as const : "asc" as const) : undefined,
    page: query.page,
    page_size: query.pageSize,
  };
  const list = useQuery({
    queryKey: ["payment-requests", "list", params],
    queryFn: () => searchPaymentRequests(params),
    placeholderData: keepPreviousData,
  });
  const counts = useQuery({ queryKey: ["payment-requests", "counts"], queryFn: getPaymentRequestCounts });
  const courses = useQuery({ queryKey: ["allCoursesForPayment"], queryFn: getCourses, staleTime: Infinity });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["payment-requests"] });

  const { byStatus, byReason, total } = useMemo(() => {
    const byStatus: Record<string, number> = {};
    const byReason: Record<string, number> = {};
    let total = 0;
    for (const { payment_status, payment_reson, count } of counts.data ?? []) {
      byStatus[payment_status] = (byStatus[payment_status] ?? 0) + count;
      byReason[payment_reson] = (byReason[payment_reson] ?? 0) + count;
      total += count;
    }
    return { byStatus, byReason: Object.entries(byReason).sort((a, b) => b[1] - a[1]), total };
  }, [counts.data]);

  const filters: DataTableFilter<PaymentRequest>[] = [
    { key: "payment_status", label: "Status", options: [...STATUSES] },
    { key: "payment_reson", label: "Reason", options: byReason.map(([reason]) => ({ value: reason, label: reasonLabel(reason) })) },
    { key: "number_type", label: "Number type", options: NUMBER_TYPES },
  ];

  const columns: DataTableColumn<PaymentRequest>[] = [
    { key: "id", header: "Request ID", cell: (r) => r.id, sortable: true },
    { key: "unique_number", header: "Reference #", cell: (r) => <span className="font-medium">{r.unique_number}</span>, sortable: true },
    { key: "payment_reson", header: "Reason", cell: (r) => reasonLabel(r.payment_reson), optional: "shown" },
    { key: "bank", header: "Bank", cell: (r) => r.bank || "-", optional: "hidden" },
    { key: "branch", header: "Branch", cell: (r) => r.branch || "-", optional: "hidden" },
    { key: "payment_reference", header: "Payment reference", cell: (r) => r.payment_reference || "-", optional: "hidden" },
    { key: "paid_date", header: "Paid date", cell: (r) => <span className="whitespace-nowrap">{r.paid_date}</span>, sortable: true, optional: "shown" },
    { key: "payment_status", header: "Status", cell: (r) => <StatusBadge status={r.payment_status} /> },
    {
      key: "paid_amount", header: "Amount (LKR)", align: "right", sortable: true,
      cell: (r) => Number(r.paid_amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (r) => (
        <Button variant="outline" size="sm" className="h-7" onClick={() => setManaged(r)} disabled={r.payment_status !== "Pending"}
          aria-label={`Manage request ${r.id}`}>
          Manage
        </Button>
      ),
    },
  ];

  const askBulk = (update: BulkUpdate) => {
    setBulk(update);
    setBulkOpen(true);
  };

  const runBulk = async () => {
    if (!bulk) return;
    const results = await Promise.allSettled(bulk.rows.map((row) => updatePaymentRequestStatus(row, bulk.status)));
    const failed = bulk.rows.filter((_, i) => results[i].status === "rejected");
    refresh();
    if (failed.length > 0) {
      // Trying again then repeats only these
      setBulk({ ...bulk, rows: failed });
      throw new Error(`${requests(failed.length)} of ${bulk.rows.length} could not be updated. The rest are saved. Try again.`);
    }
    bulk.clear();
    toast({ title: `${requests(bulk.rows.length)} ${bulk.status.toLowerCase()}` });
  };

  const alreadyDecided = bulk?.rows.filter((row) => row.payment_status !== "Pending").length ?? 0;
  const countValue = (value: number | undefined) => (counts.isError ? "-" : (value ?? 0).toLocaleString());

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader
        title="Payment Requests"
        description="Check payment slips and approve or reject them."
        actions={
          <Button variant="outline" onClick={refresh} disabled={list.isFetching}>
            <RefreshCw className={cn("mr-2 h-4 w-4", list.isFetching && "animate-spin")} />Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {STATUSES.map((status) => (
          <StatCard key={status} label={status} value={countValue(byStatus[status])} icon={STATUS_ICONS[status]} loading={counts.isPending} />
        ))}
        <StatCard label="Total" value={countValue(total)} icon={Package} loading={counts.isPending} />
      </div>

      {byReason.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">By reason</h2>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            {byReason.map(([reason, count]) => (
              <StatCard key={reason} label={reasonLabel(reason)} value={count.toLocaleString()} icon={reasonIcon(reason)} />
            ))}
          </div>
        </section>
      )}

      <DataTable
        rows={list.data?.rows}
        columns={columns}
        getRowId={(r) => String(r.id)}
        rowAction={(r) => (r.payment_status === "Pending" ? () => setManaged(r) : undefined)}
        saveColumnsAs="payment-requests"
        remote={{ query, onQueryChange: setQuery, total: list.data?.total ?? 0, updating: list.isPlaceholderData }}
        loading={list.isPending}
        error={list.error?.message}
        onRetry={refresh}
        searchPlaceholder="Search by ID, reference # or reason"
        filters={filters}
        emptyTitle="No payment requests"
        emptyDescription="Requests show here when students send a payment slip."
        bulkActions={(rows, clear) => (
          <>
            <Button size="sm" onClick={() => askBulk({ rows, status: "Approved", clear })}><Check className="mr-2 h-4 w-4" />Approve</Button>
            <Button size="sm" variant="destructive" onClick={() => askBulk({ rows, status: "Rejected", clear })}><X className="mr-2 h-4 w-4" />Reject</Button>
          </>
        )}
      />

      {bulk && (
        <ConfirmDialog
          open={bulkOpen}
          onOpenChange={setBulkOpen}
          title={`${bulk.status === "Approved" ? "Approve" : "Reject"} ${requests(bulk.rows.length)}?`}
          description={
            <div className="space-y-2">
              <p>
                {bulk.status === "Approved"
                  ? "This only changes the status. It does not add the payments to the students' accounts. To do that, open each request with Manage."
                  : "This changes the status to Rejected."}
              </p>
              {alreadyDecided > 0 && <p>{requests(alreadyDecided)} in this selection {alreadyDecided === 1 ? "was" : "were"} already approved or rejected.</p>}
            </div>
          }
          confirmLabel={bulk.status === "Approved" ? "Approve" : "Reject"}
          destructive={bulk.status === "Rejected"}
          onConfirm={runBulk}
        />
      )}

      <PaymentRequestDialog
        isOpen={!!managed}
        onOpenChange={(open) => !open && setManaged(null)}
        request={managed}
        courses={courses.data ?? []}
        onSuccess={refresh}
      />
    </div>
  );
}
