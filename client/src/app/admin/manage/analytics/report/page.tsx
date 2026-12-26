"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { differenceInYears } from "date-fns";
import { Download } from "lucide-react";
import { DataTable, PageHeader, type DataTableColumn, type DataTableFilter, type DataTableGrouping } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { getAllCities, getAllDistricts } from "@/lib/actions/locations";
import { getAllUserFullDetails } from "@/lib/actions/users";
import { downloadCsv, type CsvColumn } from "@/lib/csv";
import type { UserFullDetails } from "@/lib/types";

type Location = { id: string; name_en: string };
type Student = UserFullDetails & { cityName: string; districtName: string; ageGroup: string };

const AGE_GROUPS = ["<20", "20-25", "26-30", "31-35", "36-40", ">40", "Unknown"];
const GENDERS = ["Male", "Female", "Unknown"];

const ageGroup = (birthday: string | null | undefined) => {
  const age = birthday?.includes("-") ? differenceInYears(new Date(), new Date(birthday)) : NaN;
  if (Number.isNaN(age)) return "Unknown";
  if (age < 20) return "<20";
  if (age <= 25) return "20-25";
  if (age <= 30) return "26-30";
  if (age <= 35) return "31-35";
  return age <= 40 ? "36-40" : ">40";
};

const gender = (student: Student) => student.gender || "Unknown";

const COLUMNS: DataTableColumn<Student>[] = [
  { key: "username", header: "Student number", cell: (s) => <span className="font-medium">{s.username}</span>, sortValue: (s) => s.username },
  { key: "name", header: "Full name", cell: (s) => s.full_name, sortValue: (s) => s.full_name },
  { key: "email", header: "Email", cell: (s) => <span className="break-all">{s.e_mail || "-"}</span>, optional: "shown" },
  { key: "phone", header: "Phone", cell: (s) => s.telephone_1 || "-", optional: "shown" },
  { key: "city", header: "City", cell: (s) => s.cityName || "-", sortValue: (s) => s.cityName, optional: "shown" },
  { key: "district", header: "District", cell: (s) => s.districtName || "-", sortValue: (s) => s.districtName, optional: "shown" },
  { key: "gender", header: "Gender", cell: gender, sortValue: gender, optional: "hidden" },
  { key: "age", header: "Age group", cell: (s) => s.ageGroup, optional: "hidden" },
];

const GROUPINGS: DataTableGrouping<Student>[] = [
  { key: "district", label: "District", value: (s) => s.districtName },
  { key: "city", label: "City", value: (s) => s.cityName },
  { key: "gender", label: "Gender", value: gender },
  { key: "age", label: "Age group", value: (s) => s.ageGroup },
];

const CSV_COLUMNS: CsvColumn<Student>[] = [
  ["Username", (s) => s.username],
  ["Full Name", (s) => s.full_name],
  ["Email", (s) => s.e_mail],
  ["Phone", (s) => s.telephone_1],
  ["NIC", (s) => s.nic],
  ["Gender", (s) => s.gender],
  ["Address Line 1", (s) => s.address_line_1],
  ["Address Line 2", (s) => s.address_line_2],
  ["City", (s) => s.cityName],
  ["District", (s) => s.districtName],
  ["Name on Certificate", (s) => s.name_on_certificate],
];

export default function AnalyticsReportPage() {
  const students = useQuery<UserFullDetails[]>({ queryKey: ["allStudentDetailsForReport"], queryFn: getAllUserFullDetails, staleTime: 1000 * 60 * 15 });
  const { data: cities } = useQuery<Location[]>({ queryKey: ["allCities"], queryFn: getAllCities, staleTime: Infinity });
  const { data: districts } = useQuery<Location[]>({ queryKey: ["allDistricts"], queryFn: getAllDistricts, staleTime: Infinity });

  const rows = useMemo(() => {
    const cityNames = new Map(cities?.map((c) => [c.id, c.name_en]));
    const districtNames = new Map(districts?.map((d) => [d.id, d.name_en]));
    return students.data?.map((s): Student => ({
      ...s,
      cityName: cityNames.get(s.city) || s.city,
      districtName: districtNames.get(s.district) || s.district,
      ageGroup: ageGroup(s.birth_day),
    }));
  }, [students.data, cities, districts]);

  const filters = useMemo((): DataTableFilter<Student>[] => [
    { key: "gender", label: "Gender", value: gender, options: GENDERS },
    { key: "age", label: "Age group", value: (s) => s.ageGroup, options: AGE_GROUPS },
    { key: "district", label: "District", value: (s) => s.district, options: districts?.map((d) => ({ value: d.id, label: d.name_en })) ?? [] },
  ], [districts]);

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Detailed Student Report" description="Every student, with filters by district, age and gender. To find a city, search for its name." />
      <DataTable
        rows={rows}
        columns={COLUMNS}
        getRowId={(s) => String(s.id)}
        saveColumnsAs="analytics-report"
        loading={students.isPending}
        error={students.error?.message}
        onRetry={students.refetch}
        searchText={(s) => [s.username, s.full_name, s.e_mail, s.cityName].join(" ")}
        searchPlaceholder="Search by student number, name, email or city"
        filters={filters}
        groupings={GROUPINGS}
        toolbar={(matching) => (
          <Button variant="ghost" size="sm" className="h-9" disabled={matching.length === 0} onClick={() => downloadCsv("student_report.csv", CSV_COLUMNS, matching)}>
            <Download className="mr-2 h-4 w-4" />Export
          </Button>
        )}
        emptyTitle="No students yet"
      />
    </div>
  );
}
