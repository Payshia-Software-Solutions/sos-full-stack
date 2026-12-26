"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ConfirmDialog, DataTable, LoadingProgress, RowButton, type DataTableColumn } from "@/components/admin/ui";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { eligibleCoursesLoadKey, getEligibleConvocationCourses, updateConvocationCourses } from "@/lib/actions/certificates";
import type { EligibleConvocationCourse } from "@/lib/types";

type Row = EligibleConvocationCourse;
const rowId = (row: Row) => `${row.registration_id}-${row.course_id}`;

const columns: DataTableColumn<Row>[] = [
  {
    key: "student", header: "Student", sortValue: (row) => row.student_name ?? row.student_number,
    cell: (row) => (
      <>
        <p className="font-medium">{row.student_name || "No name"}</p>
        <p className="text-xs text-muted-foreground">{row.student_number}</p>
      </>
    ),
  },
  {
    key: "course", header: "Completed course", sortValue: (row) => row.course_name,
    cell: (row) => (
      <>
        <p>{row.course_name}</p>
        <p className="text-xs text-muted-foreground">{row.batches.map(({ course_code }) => course_code).join(", ")}</p>
      </>
    ),
  },
  {
    key: "booking", header: "Booking", sortValue: (row) => Number(row.reference_number),
    cell: (row) => (
      <>
        <p>#{row.reference_number}</p>
        <p className="text-xs text-muted-foreground">Session {row.session}{row.ceremony_number && ` · ${row.ceremony_number}`}</p>
      </>
    ),
  },
  {
    key: "package", header: "Package", sortValue: (row) => row.package_name,
    cell: (row) => (
      <>
        <p>{row.package_name || "Unknown package"}</p>
        {!row.in_package && <p className="text-xs text-amber-700 dark:text-amber-400">Does not include this course</p>}
      </>
    ),
  },
];

/** Students of a ceremony who completed a course after they booked. Adds the course to the booking. */
export function EligibleCoursesDialog({ ceremonyId, open, onOpenChange }: { ceremonyId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const queryKey = ["convocation-eligible-courses", ceremonyId];
  const [adding, setAdding] = useState<Row | null>(null);
  const [batch, setBatch] = useState("");

  const list = useQuery({
    queryKey,
    queryFn: () => getEligibleConvocationCourses(ceremonyId),
    enabled: open,
    refetchOnWindowFocus: false,
  });

  const add = useMutation({
    mutationFn: ({ row, batchCode }: { row: Row; batchCode: string }) => updateConvocationCourses({
      registrationId: row.registration_id,
      courseIds: [...row.booked_course_ids, row.course_id],
      batchCodes: [batchCode],
    }),
    onSuccess: (_, { row }) => {
      // The list takes long to load, so change it here. Other rows of the same booking must keep the new course.
      queryClient.setQueryData<Row[]>(queryKey, (rows) => rows?.filter((r) => rowId(r) !== rowId(row)).map((r) => (
        r.registration_id === row.registration_id ? { ...r, booked_course_ids: [...r.booked_course_ids, row.course_id] } : r
      )));
      for (const key of ["convocationRegistrations", "convocationFinalReport"]) queryClient.invalidateQueries({ queryKey: [key] });
      toast({ title: "Course added", description: `${row.course_name} is now in booking #${row.reference_number}.` });
    },
  });

  const start = (row: Row) => {
    setBatch(row.batches[0].course_code);
    setAdding(row);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto bg-card p-0 sm:max-w-5xl">
        <DialogHeader className="border-b px-6 py-4 pr-12 text-left">
          <DialogTitle>Newly eligible courses</DialogTitle>
          <DialogDescription>Booked students who completed one more course that is not in their booking.</DialogDescription>
        </DialogHeader>
        <div className="px-6 py-4">
          {list.isPending && !list.isError ? (
            <LoadingProgress loadKey={eligibleCoursesLoadKey(ceremonyId)} firstSeconds={10} title="Checking every booking" description="Results, payments and games of each student." />
          ) : (
            <DataTable
              rows={list.data}
              columns={[...columns, {
                key: "actions", header: "", align: "right",
                cell: (row) => <RowButton label={`Add ${row.course_name} to booking ${row.reference_number}`} icon={Plus} onClick={() => start(row)} />,
              }]}
              getRowId={rowId}
              rowAction={(row) => () => start(row)}
              error={list.isError ? list.error.message : undefined}
              onRetry={() => list.refetch()}
              searchText={(row) => [row.student_name, row.student_number, row.reference_number, row.ceremony_number, row.course_name, ...row.batches.map((b) => b.course_code)].join(" ")}
              searchPlaceholder="Search a student, booking or batch"
              filters={[
                { key: "session", label: "Session", value: (row) => String(row.session), options: Array.from(new Set(list.data?.map((r) => String(r.session)))).sort() },
                { key: "package", label: "Package", value: (row) => (row.in_package ? "yes" : "no"), options: [{ value: "yes", label: "Includes the course" }, { value: "no", label: "Does not include it" }] },
              ]}
              groupings={[{ key: "course", label: "Course", value: (row) => row.course_name }]}
              emptyTitle="No newly eligible courses"
              emptyDescription="Each completed course of the booked students is in a booking or a certificate order."
            />
          )}
        </div>
        <ConfirmDialog
          open={adding !== null}
          onOpenChange={(next) => !next && setAdding(null)}
          title="Add this course to the booking?"
          description={adding && (
            <div className="space-y-3">
              <p><b>{adding.course_name}</b> is added to booking #{adding.reference_number} of {adding.student_name || adding.student_number}.</p>
              <p>The package and the price of the booking stay the same.{!adding.in_package && ` The package "${adding.package_name || "Unknown package"}" does not include this course, so check if the student must pay more.`}</p>
              {adding.batches.length > 1 && (
                <div className="space-y-2">
                  <Label htmlFor="eligible-batch">Batch for the certificate</Label>
                  <Select value={batch} onValueChange={setBatch}>
                    <SelectTrigger id="eligible-batch"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {adding.batches.map(({ course_code, name }) => <SelectItem key={course_code} value={course_code}>{course_code} · {name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}
          confirmLabel="Add course"
          onConfirm={() => add.mutateAsync({ row: adding!, batchCode: batch })}
        />
      </DialogContent>
    </Dialog>
  );
}
