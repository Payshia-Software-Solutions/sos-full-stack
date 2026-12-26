"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, DataTable, PageHeader, RowButton, RowButtons, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { LMS_API_URL } from "@/lib/config";

type Blog = { id: number; title: string; slug: string; author: string; status: string; image_url?: string | null; created_at: string };

const imageUrl = (value: string) =>
  value.startsWith("http") ? value : `https://content-provider.pharmacollege.lk/content-provider/uploads/blogs/${value}`;

const editPath = (blog: Blog) => `/admin/blogs/${blog.id}/edit`;

const getBlogs = async (): Promise<Blog[]> => {
  const data = await (await fetch(`${LMS_API_URL}/api/blogs`)).json();
  if (!data.success) throw new Error(data.message || "Failed to load blogs");
  return data.blogs;
};

const deleteBlog = async (id: number) => {
  const data = await (await fetch(`${LMS_API_URL}/api/blogs/${id}`, { method: "DELETE" })).json();
  if (!data.success) throw new Error(data.message || "Failed to delete");
};

export default function AdminBlogsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [toDelete, setToDelete] = useState<Blog | null>(null);
  const blogs = useQuery({ queryKey: ["adminBlogs"], queryFn: getBlogs });

  const columns: DataTableColumn<Blog>[] = [
    {
      key: "title", header: "Title", sortValue: (blog) => blog.title,
      cell: (blog) => (
        <div className="flex items-center gap-3 max-md:justify-end">
          {blog.image_url && <img src={imageUrl(blog.image_url)} alt="" className="h-8 w-8 shrink-0 rounded object-cover" />}
          <Link href={editPath(blog)} className="font-medium hover:text-primary hover:underline">{blog.title}</Link>
        </div>
      ),
    },
    { key: "slug", header: "Slug", cell: (blog) => <span className="break-all">{blog.slug}</span>, optional: "shown" },
    { key: "author", header: "Author", cell: (blog) => blog.author, sortValue: (blog) => blog.author, optional: "shown" },
    { key: "status", header: "Status", cell: (blog) => <StatusBadge status={blog.status} />, sortValue: (blog) => blog.status },
    {
      key: "created", header: "Created", sortValue: (blog) => blog.created_at, optional: "shown",
      cell: (blog) => <span className="whitespace-nowrap">{blog.created_at?.slice(0, 10)}</span>,
    },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (blog) => (
        <RowButtons>
          <RowButton label={`Edit ${blog.title}`} icon={Edit} href={editPath(blog)} />
          <RowButton label={`Delete ${blog.title}`} icon={Trash2} destructive onClick={() => setToDelete(blog)} />
        </RowButtons>
      ),
    },
  ];

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Blogs" description="Articles shown on the website."
        actions={<Button asChild><Link href="/admin/blogs/create"><Plus className="mr-2 h-4 w-4" />Create Blog</Link></Button>} />
      <DataTable
        rows={blogs.data}
        columns={columns}
        getRowId={(blog) => String(blog.id)}
        rowAction={(blog) => () => router.push(editPath(blog))}
        saveColumnsAs="blogs"
        loading={blogs.isPending}
        error={blogs.error?.message}
        onRetry={blogs.refetch}
        searchText={(blog) => [blog.title, blog.slug, blog.author].join(" ")}
        searchPlaceholder="Search by title, slug or author"
        groupings={[{ key: "status", label: "Status", value: (blog) => blog.status }, { key: "author", label: "Author", value: (blog) => blog.author }]}
        emptyTitle="No blogs yet"
        emptyDescription="Use Create Blog to add the first one."
      />
      <ConfirmDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this blog?" description={`"${toDelete?.title}" is removed from the website. This cannot be undone.`}
        confirmLabel="Delete blog" destructive
        onConfirm={async () => {
          await deleteBlog(toDelete!.id);
          queryClient.invalidateQueries({ queryKey: ["adminBlogs"] });
        }} />
    </div>
  );
}
