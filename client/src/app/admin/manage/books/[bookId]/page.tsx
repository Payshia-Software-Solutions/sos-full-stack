

"use client";

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog, DataTable, PageHeader, RowButton, RowButtons, type DataTableColumn } from '@/components/admin/ui';
import { PlusCircle, Loader2, Edit, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getChaptersByBook, createChapter, updateChapter, deleteChapter, getBookById } from '@/lib/actions/books';
import type { Chapter, CreateChapterPayload, Book, UpdateChapterPayload } from '@/lib/types';
import { useAuth } from '@/contexts/AuthContext';
import Link from 'next/link';

const chapterFormSchema = z.object({
  chapter_number: z.string().min(1, "Chapter number is required."),
  chapter_title: z.string().min(3, "Chapter title must be at least 3 characters."),
});

type ChapterFormValues = z.infer<typeof chapterFormSchema>;

const ChapterForm = ({ bookId, chapter, onClose }: { bookId: string, chapter?: Chapter | null, onClose: () => void; }) => {
    const queryClient = useQueryClient();
    const { user } = useAuth();
    
    const form = useForm<ChapterFormValues>({
        resolver: zodResolver(chapterFormSchema),
        defaultValues: {
            chapter_number: chapter?.chapter_number || '',
            chapter_title: chapter?.chapter_title || '',
        }
    });

    useEffect(() => {
        if(chapter) {
            form.reset({
                chapter_number: chapter.chapter_number,
                chapter_title: chapter.chapter_title,
            });
        } else {
             form.reset({
                chapter_number: '',
                chapter_title: '',
            });
        }
    }, [chapter, form]);

    const mutation = useMutation({
        mutationFn: (data: ChapterFormValues) => {
            if (!user?.username) {
                throw new Error('You must be logged in.');
            }
            if (chapter) {
                 const payload: UpdateChapterPayload = { ...data, book_id: bookId, update_by: user.username };
                 return updateChapter(chapter.chapter_id, payload);
            } else {
                 const payload: CreateChapterPayload = { ...data, book_id: bookId, created_by: user.username, update_by: user.username };
                 return createChapter(payload);
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['chapters', bookId] });
            toast({ title: 'Success', description: `Chapter ${chapter ? 'updated' : 'created'} successfully.` });
            onClose();
        },
        onError: (error: Error) => toast({ variant: 'destructive', title: 'Error', description: error.message })
    });

    const onSubmit = (data: ChapterFormValues) => {
        mutation.mutate(data);
    };

    return (
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
                <Label htmlFor="chapter_number">Chapter Number</Label>
                <Input id="chapter_number" {...form.register('chapter_number')} />
                {form.formState.errors.chapter_number && <p className="text-sm text-destructive">{form.formState.errors.chapter_number.message}</p>}
            </div>
             <div className="space-y-2">
                <Label htmlFor="chapter_title">Chapter Title</Label>
                <Input id="chapter_title" {...form.register('chapter_title')} />
                {form.formState.errors.chapter_title && <p className="text-sm text-destructive">{form.formState.errors.chapter_title.message}</p>}
            </div>
            <DialogFooter>
                <DialogClose asChild><Button type="button" variant="outline" disabled={mutation.isPending}>Cancel</Button></DialogClose>
                <Button type="submit" disabled={mutation.isPending}>
                    {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {chapter ? "Save Changes" : "Create Chapter"}
                </Button>
            </DialogFooter>
        </form>
    );
}

export default function BookChaptersPage() {
    const params = useParams();
    const router = useRouter();
    const bookId = params.bookId as string;
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
    const [chapterToDelete, setChapterToDelete] = useState<Chapter | null>(null);
    const queryClient = useQueryClient();

    const { data: book, isLoading: isLoadingBook } = useQuery<Book>({
        queryKey: ['book', bookId],
        queryFn: () => getBookById(bookId),
        enabled: !!bookId,
    });
    
    const chapters = useQuery<Chapter[]>({
        queryKey: ['chapters', bookId],
        queryFn: () => getChaptersByBook(bookId),
        enabled: !!bookId,
    });

    const handleCreate = () => {
        setSelectedChapter(null);
        setIsFormOpen(true);
    }
    
    const handleEdit = (chapter: Chapter) => {
        setSelectedChapter(chapter);
        setIsFormOpen(true);
    }

    const chapterPath = (chapter: Chapter) => `/admin/manage/books/${bookId}/chapters/${chapter.chapter_id}`;

    const columns: DataTableColumn<Chapter>[] = [
        { key: "number", header: "Chapter", cell: (chapter) => chapter.chapter_number, sortValue: (chapter) => chapter.chapter_number },
        {
            key: "title", header: "Title", sortValue: (chapter) => chapter.chapter_title,
            cell: (chapter) => <Link href={chapterPath(chapter)} className="font-medium hover:text-primary hover:underline">{chapter.chapter_title}</Link>,
        },
        { key: "created", header: "Created", cell: (chapter) => <span className="whitespace-nowrap">{chapter.created_at?.slice(0, 10)}</span>, sortValue: (chapter) => chapter.created_at },
        {
            key: "actions", header: "Actions", align: "right",
            cell: (chapter) => (
                <RowButtons>
                    <RowButton label={`Edit ${chapter.chapter_title}`} icon={Edit} onClick={() => handleEdit(chapter)} />
                    <RowButton label={`Delete ${chapter.chapter_title}`} icon={Trash2} destructive onClick={() => setChapterToDelete(chapter)} />
                </RowButtons>
            ),
        },
    ];

    return (
        <div className="p-4 md:p-8 space-y-8 pb-20">
            <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{selectedChapter ? "Edit" : "Add New"} Chapter</DialogTitle>
                        <DialogDescription>
                          {selectedChapter ? `Editing chapter for "${book?.book_name}"` : `Add a new chapter to "${book?.book_name}"`}.
                        </DialogDescription>
                    </DialogHeader>
                    <ChapterForm bookId={bookId} chapter={selectedChapter} onClose={() => setIsFormOpen(false)} />
                </DialogContent>
            </Dialog>

            <ConfirmDialog open={chapterToDelete !== null} onOpenChange={(open) => !open && setChapterToDelete(null)}
                title="Delete this chapter?" description={`"${chapterToDelete?.chapter_title}" is deleted for good.`}
                confirmLabel="Delete chapter" destructive
                onConfirm={async () => {
                    await deleteChapter(chapterToDelete!.chapter_id);
                    queryClient.invalidateQueries({ queryKey: ['chapters', bookId] });
                    toast({ title: 'Chapter deleted' });
                }} />

            <PageHeader title={isLoadingBook ? <Skeleton className="h-9 w-64" /> : book?.book_name ?? "Book"} description="The chapters of this book."
                actions={<Button onClick={handleCreate}><PlusCircle className="mr-2 h-4 w-4" /> Add Chapter</Button>} />

            <DataTable
                rows={chapters.data}
                columns={columns}
                getRowId={(chapter) => String(chapter.chapter_id)}
                rowAction={(chapter) => () => router.push(chapterPath(chapter))}
                loading={chapters.isPending}
                error={chapters.error?.message}
                onRetry={chapters.refetch}
                searchText={(chapter) => `${chapter.chapter_number} ${chapter.chapter_title}`}
                searchPlaceholder="Search by number or title"
                emptyTitle="No chapters yet"
                emptyDescription="Use Add Chapter to add the first one."
            />
        </div>
    );
}
