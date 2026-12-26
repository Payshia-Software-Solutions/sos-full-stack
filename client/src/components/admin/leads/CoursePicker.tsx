"use client";

import { useQuery } from "@tanstack/react-query";
import { SearchSelect } from "@/components/admin/ui";
import { getBatches } from "@/lib/actions/courses";

export const useBatches = () => useQuery({ queryKey: ["allBatches"], queryFn: getBatches, staleTime: 1000 * 60 * 5 });

const GENERAL = { value: "", label: "General inquiry, no course chosen" };

/** Picks a batch by name or code. An empty value is a general inquiry. */
export function CoursePicker({ id, value, onChange }: { id: string; value: string; onChange: (courseCode: string) => void }) {
  const { data: batches = [], isPending, isError } = useBatches();
  // Older leads hold the id of the batch, not its code
  const chosen = batches.find((batch) => batch.courseCode === value || batch.id === value);

  return (
    <SearchSelect
      id={id}
      value={chosen?.courseCode ?? value}
      onChange={onChange}
      options={[GENERAL, ...batches.map((batch) => ({ value: batch.courseCode, label: batch.name, note: batch.courseCode }))]}
      searchPlaceholder="Search by course name or code"
      emptyText={isPending ? "Loading courses..." : isError ? "Could not load the courses." : "No course found."}
    />
  );
}
