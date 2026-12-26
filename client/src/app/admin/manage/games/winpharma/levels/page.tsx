"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Edit, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, DataTable, FormDialog, FormField, PageHeader, RowButton, RowButtons, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { getCourses } from "@/lib/actions/courses";
import { createWinPharmaLevel, deleteWinPharmaLevel, getWinPharmaLevels, updateWinPharmaLevel } from "@/lib/actions/games";
import type { WinPharmaLevel } from "@/lib/types";

type Draft = { level: WinPharmaLevel | null; course_code: string; level_name: string; is_active: number };

const idOf = (level: WinPharmaLevel) => String(level.id || level.level_id);
const hrefOf = (level: WinPharmaLevel) => `/admin/manage/games/winpharma/levels/${idOf(level)}`;
const statusOf = (level: WinPharmaLevel) => (Number(level.is_active) === 1 ? "Active" : "Inactive");

function LevelsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const askedCourse = useSearchParams().get("courseCode") ?? "";

  const [draft, setDraft] = useState<Draft | null>(null);
  const [toDelete, setToDelete] = useState<WinPharmaLevel | null>(null);

  const { data: courses = [] } = useQuery({ queryKey: ["courses"], queryFn: getCourses });
  const levels = useQuery({ queryKey: ["winPharmaLevels"], queryFn: getWinPharmaLevels });

  /** Newest first. */
  const rows = useMemo(() => levels.data && [...levels.data].sort((a, b) => Number(idOf(b)) - Number(idOf(a))), [levels.data]);
  const codes = useMemo(() => {
    const used = new Set(rows?.map((level) => level.course_code));
    if (askedCourse) used.add(askedCourse);
    return [...used];
  }, [rows, askedCourse]);

  const edit = (level: WinPharmaLevel | null) => setDraft({
    level,
    course_code: level?.course_code ?? askedCourse,
    level_name: level?.level_name ?? "",
    is_active: level ? Number(level.is_active) : 1,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["winPharmaLevels"] });

  const save = async () => {
    const { level, ...values } = draft!;
    const data = { ...values, level_name: values.level_name.trim() };
    if (level) {
      await updateWinPharmaLevel(idOf(level), { ...data, created_at: level.created_at, created_by: level.created_by });
    } else {
      await createWinPharmaLevel({ ...data, created_at: format(new Date(), "yyyy-MM-dd HH:mm:ss"), created_by: user?.username || "admin_user" });
    }
    refresh();
    toast({ title: level ? "Level saved" : "Level added" });
  };

  const columns: DataTableColumn<WinPharmaLevel>[] = [
    { key: "name", header: "Level", cell: (level) => <Link href={hrefOf(level)} className="font-medium hover:underline">{level.level_name}</Link>, sortValue: (level) => level.level_name },
    { key: "course", header: "Batch", cell: (level) => level.course_code, sortValue: (level) => level.course_code },
    { key: "status", header: "Status", cell: (level) => <StatusBadge status={statusOf(level)} />, sortValue: statusOf },
    { key: "by", header: "Added by", cell: (level) => level.created_by || "-", sortValue: (level) => level.created_by, optional: "shown" },
    { key: "at", header: "Added on", cell: (level) => level.created_at?.slice(0, 10) || "-", sortValue: (level) => level.created_at, optional: "shown" },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (level) => (
        <RowButtons>
          <RowButton label={`Edit ${level.level_name} of ${level.course_code}`} icon={Edit} onClick={() => edit(level)} />
          <RowButton label={`Delete ${level.level_name} of ${level.course_code}`} icon={Trash2} destructive onClick={() => setToDelete(level)} />
        </RowButtons>
      ),
    },
  ];

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="WinPharma Levels" description="The levels of each batch. Open a level to set up its tasks."
        actions={<Button onClick={() => edit(null)}><Plus className="mr-2 h-4 w-4" />Add level</Button>} />

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={idOf}
        rowAction={(level) => () => router.push(hrefOf(level))}
        loading={levels.isPending}
        error={levels.error?.message}
        onRetry={levels.refetch}
        searchText={(level) => `${level.level_name} ${level.course_code}`}
        searchPlaceholder="Search level or batch"
        filters={[
          { key: "status", label: "Status", value: statusOf, options: ["Active", "Inactive"] },
          { key: "course", label: "Batch", value: (level) => level.course_code, options: codes },
        ]}
        startFilters={askedCourse ? { course: askedCourse } : undefined}
        groupings={[{ key: "course", label: "Batch", value: (level) => level.course_code }]}
        saveColumnsAs="winpharma_levels"
        emptyTitle="No levels yet"
        emptyDescription="Use Add level to add the first one."
      />

      <FormDialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)} size="sm"
        title={draft?.level ? "Edit level" : "Add level"}
        submitLabel={draft?.level ? "Save level" : "Add level"}
        submitDisabled={!draft?.course_code || draft.level_name.trim().length < 3}
        onSubmit={save}>
        {draft && (
          <div className="space-y-4">
            <FormField id="level-course" label="Batch" required>
              <Select value={draft.course_code} onValueChange={(course_code) => setDraft({ ...draft, course_code })}>
                <SelectTrigger id="level-course"><SelectValue placeholder="Select a batch" /></SelectTrigger>
                <SelectContent>
                  {courses.map((course) => <SelectItem key={course.courseCode} value={course.courseCode}>{course.name} ({course.courseCode})</SelectItem>)}
                </SelectContent>
              </Select>
            </FormField>
            <FormField id="level-name" label="Level name" required hint="At least 3 characters.">
              <Input id="level-name" value={draft.level_name} onChange={(event) => setDraft({ ...draft, level_name: event.target.value })}
                placeholder="Level 01" aria-describedby="level-name-message" />
            </FormField>
            <FormField id="level-status" label="Status">
              <Select value={String(draft.is_active)} onValueChange={(value) => setDraft({ ...draft, is_active: Number(value) })}>
                <SelectTrigger id="level-status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Active</SelectItem>
                  <SelectItem value="0">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
        )}
      </FormDialog>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Delete ${toDelete?.level_name} of ${toDelete?.course_code}?`}
        description="This cannot be undone."
        confirmLabel="Delete level"
        destructive
        onConfirm={async () => {
          await deleteWinPharmaLevel(idOf(toDelete!));
          refresh();
          toast({ title: "Level deleted" });
        }}
      />
    </div>
  );
}

export default function ManageWinPharmaLevelsPage() {
  return <Suspense><LevelsPage /></Suspense>;
}
