"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, DataTable, PageHeader, RowButton, RowButtons, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { deleteCourseContent, getBatches, getCourseContentTitles } from "@/lib/actions/courses";
import type { Batch, CourseContent } from "@/lib/types";

const editPath = (content: CourseContent) => `/admin/recordings/edit/${content.id}?course=${content.course_code}`;

const COLUMNS = (onDelete: (content: CourseContent) => void): DataTableColumn<CourseContent>[] => [
  {
    key: "module", header: "Module", sortValue: (content) => content.title_name,
    cell: (content) => <Link href={editPath(content)} className="font-medium hover:text-primary hover:underline">{content.title_name}</Link>,
  },
  { key: "type", header: "Type", cell: (content) => content.resource_type, sortValue: (content) => content.resource_type },
  {
    key: "description", header: "Description", optional: "shown",
    cell: (content) => <div className="md:max-w-xs md:truncate" title={content.description}>{content.description || "-"}</div>,
  },
  {
    key: "link", header: "Link or file", optional: "shown",
    cell: (content) => (
      <div className="break-all md:max-w-xs md:truncate">
        {content.web_link
          ? <a href={content.web_link} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{content.web_link}</a>
          : content.file_path || "-"}
      </div>
    ),
  },
  {
    key: "actions", header: "Actions", align: "right",
    cell: (content) => (
      <RowButtons>
        <RowButton label={`Edit ${content.title_name}`} icon={Edit} href={editPath(content)} />
        <RowButton label={`Delete ${content.title_name}`} icon={Trash2} destructive onClick={() => onDelete(content)} />
      </RowButtons>
    ),
  },
];

export default function AdminRecordingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [courseCode, setCourseCode] = useState("CPCC2");
  const [toDelete, setToDelete] = useState<CourseContent | null>(null);

  const { data: batches } = useQuery<Batch[]>({ queryKey: ["batches"], queryFn: getBatches });
  const contents = useQuery<CourseContent[]>({
    queryKey: ["adminCourseContent", courseCode],
    queryFn: () => getCourseContentTitles(courseCode),
  });

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Course Content" description="Video recordings, links and files of each batch."
        actions={<Button asChild><Link href={`/admin/recordings/create?course=${courseCode}`}><Plus className="mr-2 h-4 w-4" />Add Content</Link></Button>} />
      <DataTable
        key={courseCode}
        rows={contents.data}
        columns={COLUMNS(setToDelete)}
        getRowId={(content) => String(content.id)}
        rowAction={(content) => () => router.push(editPath(content))}
        saveColumnsAs="recordings"
        loading={contents.isPending}
        error={contents.error?.message}
        onRetry={contents.refetch}
        searchText={(content) => [content.title_name, content.resource_type, content.description].join(" ")}
        searchPlaceholder="Search by module, type or description"
        groupings={[{ key: "module", label: "Module", value: (content) => content.title_name }, { key: "type", label: "Type", value: (content) => content.resource_type }]}
        toolbar={
          <Select value={courseCode} onValueChange={setCourseCode}>
            <SelectTrigger className="h-9 w-56" aria-label="Batch"><SelectValue placeholder="Select a batch" /></SelectTrigger>
            <SelectContent>
              {batches?.map((batch) => <SelectItem key={batch.courseCode} value={batch.courseCode}>{batch.name} ({batch.courseCode})</SelectItem>)}
            </SelectContent>
          </Select>
        }
        emptyTitle="No content for this batch yet"
        emptyDescription="Use Add Content to add the first recording, link or file."
      />
      <ConfirmDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this content?" description={`"${toDelete?.title_name}" is deleted for good. Students of ${courseCode} no longer see it.`}
        confirmLabel="Delete content" destructive
        onConfirm={async () => {
          await deleteCourseContent(toDelete!.id);
          queryClient.invalidateQueries({ queryKey: ["adminCourseContent", courseCode] });
          toast({ title: "Content deleted" });
        }} />
    </div>
  );
}
