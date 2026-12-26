"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit, ImageIcon, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, DataTable, FormDialog, FormField, PageHeader, RowButton, RowButtons, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { createWinPharmaTask, deleteWinPharmaTask, getWinPharmaLevelById, getWinPharmaTasks, updateWinPharmaTask } from "@/lib/actions/games";
import type { WinPharmaTask } from "@/lib/types";

const FILES_URL = "https://content-provider.pharmacollege.lk";

type Draft = { task: WinPharmaTask | null; title: string; cover: File | null; video: string; content: string; active: string };

const idOf = (task: WinPharmaTask) => String(task.resource_id || task.id);
const statusOf = (task: WinPharmaTask) => (Number(task.is_active) === 1 ? "Active" : "Inactive");
const titleOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

const isUrl = (text: string) => {
  try {
    new URL(text);
    return true;
  } catch {
    return false;
  }
};

export default function ManageWinPharmaLevelTasksPage() {
  const { levelId } = useParams<{ levelId: string }>();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [toDelete, setToDelete] = useState<WinPharmaTask | null>(null);

  const { data: level } = useQuery({ queryKey: ["winPharmaLevel", levelId], queryFn: () => getWinPharmaLevelById(levelId) });
  const tasks = useQuery({ queryKey: ["winPharmaTasks", levelId], queryFn: () => getWinPharmaTasks(levelId) });
  const rows = useMemo(() => tasks.data && [...tasks.data].sort((a, b) => titleOrder.compare(a.resource_title, b.resource_title)), [tasks.data]);

  const edit = (task: WinPharmaTask | null) => setDraft({
    task,
    title: task?.resource_title ?? "",
    cover: null,
    video: task?.video_url ?? "",
    content: task?.resource_data ?? "",
    active: task && Number(task.is_active) !== 1 ? "0" : "1",
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["winPharmaTasks", levelId] });

  const videoError = draft?.video && !isUrl(draft.video) ? "Type a full link, such as https://www.youtube.com/watch?v=..." : undefined;

  const save = async () => {
    const { task, title, cover, video, content, active } = draft!;
    if (!user?.username) throw new Error("Sign in again to save.");
    const data = new FormData();
    data.append("level_id", levelId);
    data.append("resource_title", title);
    data.append("resource_data", content);
    data.append("created_by", user.username);
    data.append("is_active", active);
    // The server keeps the old link unless it gets an empty one
    if (video || task?.video_url) data.append("video_url", video);
    if (cover) data.append("task_cover", cover);
    await (task ? updateWinPharmaTask(idOf(task), data) : createWinPharmaTask(data));
    refresh();
    toast({ title: task ? "Task saved" : "Task added" });
  };

  const columns: DataTableColumn<WinPharmaTask>[] = [
    {
      key: "cover", header: "Cover",
      cell: (task) => task.task_cover
        ? <img src={`${FILES_URL}/${task.task_cover}`} alt="" loading="lazy" className="h-10 w-16 rounded border bg-muted object-cover" />
        : <span className="flex h-10 w-16 items-center justify-center rounded border bg-muted" title="No cover"><ImageIcon className="h-4 w-4 text-muted-foreground" aria-hidden /></span>,
    },
    { key: "title", header: "Task", cell: (task) => <span className="font-medium">{task.resource_title}</span>, sortValue: (task) => task.resource_title },
    { key: "content", header: "Content", cell: (task) => (task.resource_data?.trim() ? "Added" : "Empty"), sortValue: (task) => (task.resource_data?.trim() ? "Added" : "Empty") },
    {
      key: "video", header: "Video",
      cell: (task) => task.video_url ? <a href={task.video_url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Open video</a> : "-",
    },
    { key: "status", header: "Status", cell: (task) => <StatusBadge status={statusOf(task)} />, sortValue: statusOf },
    { key: "id", header: "ID", cell: (task) => idOf(task), sortValue: (task) => Number(idOf(task)), optional: "hidden" },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (task) => (
        <RowButtons>
          <RowButton label={`Edit ${task.resource_title}`} icon={Edit} onClick={() => edit(task)} />
          <RowButton label={`Delete ${task.resource_title}`} icon={Trash2} destructive onClick={() => setToDelete(task)} />
        </RowButtons>
      ),
    },
  ];

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title={level?.level_name ? `Tasks of ${level.level_name}` : "Tasks"}
        description={level?.course_code ? `What students of ${level.course_code} do in this level.` : "What students do in this level."}
        actions={<Button onClick={() => edit(null)}><Plus className="mr-2 h-4 w-4" />Add task</Button>} />

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={idOf}
        rowAction={(task) => () => edit(task)}
        loading={tasks.isPending}
        error={tasks.error?.message}
        onRetry={tasks.refetch}
        searchText={(task) => task.resource_title}
        searchPlaceholder="Search tasks"
        filters={[{ key: "status", label: "Status", value: statusOf, options: ["Active", "Inactive"] }]}
        saveColumnsAs="winpharma_tasks"
        emptyTitle="No tasks yet"
        emptyDescription="Use Add task to add the first one."
      />

      <FormDialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}
        title={draft?.task ? "Edit task" : "Add task"}
        submitLabel={draft?.task ? "Save task" : "Add task"}
        submitDisabled={!draft || draft.title.trim().length < 3 || draft.content === "" || !!videoError}
        onSubmit={save}>
        {draft && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="task-title" label="Title" required hint="At least 3 characters.">
              <Input id="task-title" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} aria-describedby="task-title-message" />
            </FormField>
            <FormField id="task-status" label="Status">
              <Select value={draft.active} onValueChange={(active) => setDraft({ ...draft, active })}>
                <SelectTrigger id="task-status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Active</SelectItem>
                  <SelectItem value="0">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField id="task-cover" label="Cover image" wide
              hint={draft.task?.task_cover && (
                <>Leave empty to keep the <a href={`${FILES_URL}/${draft.task.task_cover}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">current cover</a>.</>
              )}>
              <Input id="task-cover" type="file" accept="image/*" onChange={(event) => setDraft({ ...draft, cover: event.target.files?.[0] ?? null })} />
            </FormField>
            <FormField id="task-video" label="Video link" wide error={videoError} hint="Students see the video on the task page.">
              <Input id="task-video" value={draft.video} onChange={(event) => setDraft({ ...draft, video: event.target.value.trim() })}
                placeholder="https://www.youtube.com/watch?v=..." aria-invalid={!!videoError} aria-describedby="task-video-message" />
            </FormField>
            <FormField id="task-content" label="Content" required wide hint="Text, HTML, or the embed code of a video.">
              <Textarea id="task-content" value={draft.content} onChange={(event) => setDraft({ ...draft, content: event.target.value })}
                className="min-h-40 font-mono text-xs" aria-describedby="task-content-message" />
            </FormField>
          </div>
        )}
      </FormDialog>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Delete "${toDelete?.resource_title}"?`}
        description="This cannot be undone."
        confirmLabel="Delete task"
        destructive
        onConfirm={async () => {
          await deleteWinPharmaTask(idOf(toDelete!));
          refresh();
          toast({ title: "Task deleted" });
        }}
      />
    </div>
  );
}
