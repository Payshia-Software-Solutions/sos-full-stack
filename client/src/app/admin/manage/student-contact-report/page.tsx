"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { DataTable, EmptyState, PageHeader, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getBatches } from "@/lib/actions/courses";
import { getStudentContactsReport, type StudentContactReport } from "@/lib/actions/reports";
import { downloadCsv, type CsvColumn } from "@/lib/csv";
import type { Batch } from "@/lib/types";

const fullName = (student: StudentContactReport) => `${student.fname} ${student.lname}`;
const city = (student: StudentContactReport) => student.city_name || student.original_city;
const district = (student: StudentContactReport) => student.district_name || student.original_district;

const COLUMNS: DataTableColumn<StudentContactReport>[] = [
  { key: "name", header: "Student", cell: (student) => <span className="font-medium">{fullName(student)}</span>, sortValue: fullName },
  { key: "username", header: "Student number", cell: (student) => student.username, sortValue: (student) => student.username },
  { key: "email", header: "Email", cell: (student) => <span className="break-all">{student.email || "-"}</span>, optional: "shown" },
  { key: "phone", header: "Mobile", cell: (student) => student.phone || "-", optional: "shown" },
  { key: "tel1", header: "Tel 1", cell: (student) => student.telephone_1 || "-", optional: "shown" },
  { key: "tel2", header: "Tel 2", cell: (student) => student.telephone_2 || "-", optional: "hidden" },
  { key: "address1", header: "Address line 1", cell: (student) => student.address_line_1 || "-", optional: "shown" },
  { key: "address2", header: "Address line 2", cell: (student) => student.address_line_2 || "-", optional: "hidden" },
  { key: "city", header: "City", cell: (student) => city(student) || "-", sortValue: city, optional: "shown" },
  { key: "district", header: "District", cell: (student) => district(student) || "-", sortValue: district, optional: "shown" },
];

const CSV_COLUMNS: CsvColumn<StudentContactReport>[] = [
  ["Student Name", fullName],
  ["Username", (s) => s.username],
  ["Email", (s) => s.email],
  ["Phone", (s) => s.phone],
  ["Telephone 1", (s) => s.telephone_1],
  ["Telephone 2", (s) => s.telephone_2],
  ["Address Line 1", (s) => s.address_line_1],
  ["Address Line 2", (s) => s.address_line_2],
  ["City", city],
  ["District", district],
];

export default function StudentContactReportPage() {
  const [batch, setBatch] = useState("");
  const { data: batches } = useQuery<Batch[]>({ queryKey: ["batches"], queryFn: getBatches });
  const report = useQuery<StudentContactReport[]>({
    queryKey: ["studentContactReport", batch],
    queryFn: () => getStudentContactsReport(batch),
    enabled: batch !== "",
  });

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Student Contact Report" description="Phone numbers and addresses of the students in a batch."
        actions={
          <Select value={batch} onValueChange={setBatch}>
            <SelectTrigger className="w-72" aria-label="Batch"><SelectValue placeholder="Select a batch" /></SelectTrigger>
            <SelectContent>
              {batches?.map((b) => <SelectItem key={b.id} value={b.courseCode}>{b.name} ({b.courseCode})</SelectItem>)}
            </SelectContent>
          </Select>
        } />
      {batch === "" ? (
        <Card><EmptyState title="Select a batch" description="The contacts of its students show here." /></Card>
      ) : (
        <DataTable
          key={batch}
          rows={report.data}
          columns={COLUMNS}
          getRowId={(student) => String(student.user_id)}
          saveColumnsAs="student-contacts"
          loading={report.isPending}
          error={report.error?.message}
          onRetry={report.refetch}
          searchText={(student) => [fullName(student), student.username, city(student)].join(" ")}
          searchPlaceholder="Search by name, student number or city"
          groupings={[{ key: "district", label: "District", value: district }, { key: "city", label: "City", value: city }]}
          toolbar={(matching) => (
            <Button variant="ghost" size="sm" className="h-9" disabled={matching.length === 0} onClick={() => downloadCsv(`Student_Contacts_${batch}.csv`, CSV_COLUMNS, matching)}>
              <Download className="mr-2 h-4 w-4" />Export
            </Button>
          )}
          emptyTitle="No students in this batch"
        />
      )}
    </div>
  );
}
