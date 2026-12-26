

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
import { getSectionsByBook, createSection, updateSection, deleteSection, getBookById } from '@/lib/actions/books';
import type { Section, CreateSectionPayload, UpdateSectionPayload, Book, Chapter } from '@/lib/types';
import { useAuth } from '@/contexts/AuthContext';
import Link from 'next/link';

const sectionFormSchema = z.object({
  section_order: z.string().min(1, "Section order is required."),
  section_heading: z.string().min(3, "Section heading is required."),
});

type SectionFormValues = z.infer<typeof sectionFormSchema>;

const SectionForm = ({ chapterId, section, onClose }: { chapterId: string, section?: Section | null, onClose: () => void; }) => {
    const queryClient = useQueryClient();
    const { user } = useAuth();
    
    const form = useForm<SectionFormValues>({
        resolver: zodResolver(sectionFormSchema),
        defaultValues: {
            section_order: section?.section_order || '',
            section_heading: section?.section_heading || '',
        }
    });

    useEffect(() => {
        if(section) {
            form.reset({
                section_order: section.section_order,
                section_heading: section.section_heading,
            });
        } else {
             form.reset({
                section_order: '',
                section_heading: '',
            });
        }
    }, [section, form]);

    const mutation = useMutation({
        mutationFn: (data: SectionFormValues) => {
            if (!user?.username) {
                throw new Error('You must be logged in.');
            }
            if (section) {
                 const payload: UpdateSectionPayload = { ...data, chapter_id: chapterId, update_by: user.username };
                 return updateSection(section.section_id, payload);
            } else {
                 const payload: CreateSectionPayload = { ...data, chapter_id: chapterId, created_by: user.username, update_by: user.username };
                 return createSection(payload);
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['sections'] });
            toast({ title: 'Success', description: `Section ${section ? 'updated' : 'created'} successfully.` });
            onClose();
        },
        onError: (error: Error) => toast({ variant: 'destructive', title: 'Error', description: error.message })
    });

    const onSubmit = (data: SectionFormValues) => {
        mutation.mutate(data);
    };

    return (
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
                <Label htmlFor="section_order">Section Order</Label>
                <Input id="section_order" {...form.register('section_order')} />
                {form.formState.errors.section_order && <p className="text-sm text-destructive">{form.formState.errors.section_order.message}</p>}
            </div>
             <div className="space-y-2">
                <Label htmlFor="section_heading">Section Heading</Label>
                <Input id="section_heading" {...form.register('section_heading')} />
                {form.formState.errors.section_heading && <p className="text-sm text-destructive">{form.formState.errors.section_heading.message}</p>}
            </div>
            <DialogFooter>
                <DialogClose asChild><Button type="button" variant="outline" disabled={mutation.isPending}>Cancel</Button></DialogClose>
                <Button type="submit" disabled={mutation.isPending}>
                    {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {section ? "Save Changes" : "Create Section"}
                </Button>
            </DialogFooter>
        </form>
    );
}

export default function ChapterSectionsPage() {
    const params = useParams();
    const router = useRouter();
    const bookId = params.bookId as string;
    const chapterId = params.chapterId as string;
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [selectedSection, setSelectedSection] = useState<Section | null>(null);
    const [sectionToDelete, setSectionToDelete] = useState<Section | null>(null);
    const queryClient = useQueryClient();

     const { data: book, isLoading: isLoadingBook } = useQuery<Book>({
        queryKey: ['book', bookId],
        queryFn: () => getBookById(bookId),
        enabled: !!bookId,
    });
    
    const sections = useQuery<Section[]>({
        queryKey: ['sections', bookId],
        queryFn: () => getSectionsByBook(bookId),
        enabled: !!bookId,
    });

    const chapterSections = sections.data
        ?.filter(s => s.chapter_id === chapterId)
        .sort((a, b) => parseInt(a.section_order) - parseInt(b.section_order));

    const handleCreate = () => {
        setSelectedSection(null);
        setIsFormOpen(true);
    }
    
    const handleEdit = (section: Section) => {
        setSelectedSection(section);
        setIsFormOpen(true);
    }
    
    const sectionPath = (section: Section) => `/admin/manage/books/${bookId}/chapters/${chapterId}/sections/${section.section_id}`;

    const columns: DataTableColumn<Section>[] = [
        { key: "order", header: "Order", cell: (section) => section.section_order, sortValue: (section) => Number(section.section_order) },
        {
            key: "heading", header: "Heading", sortValue: (section) => section.section_heading,
            cell: (section) => <Link href={sectionPath(section)} className="font-medium hover:text-primary hover:underline">{section.section_heading}</Link>,
        },
        { key: "created", header: "Created", cell: (section) => <span className="whitespace-nowrap">{section.created_at?.slice(0, 10)}</span>, sortValue: (section) => section.created_at },
        {
            key: "actions", header: "Actions", align: "right",
            cell: (section) => (
                <RowButtons>
                    <RowButton label={`Edit ${section.section_heading}`} icon={Edit} onClick={() => handleEdit(section)} />
                    <RowButton label={`Delete ${section.section_heading}`} icon={Trash2} destructive onClick={() => setSectionToDelete(section)} />
                </RowButtons>
            ),
        },
    ];

    return (
        <div className="p-4 md:p-8 space-y-8 pb-20">
            <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{selectedSection ? "Edit" : "Add New"} Section</DialogTitle>
                        <DialogDescription>
                          {selectedSection ? `Editing section in chapter ${chapterId}` : `Add a new section to chapter ${chapterId}`}.
                        </DialogDescription>
                    </DialogHeader>
                    <SectionForm chapterId={chapterId} section={selectedSection} onClose={() => setIsFormOpen(false)} />
                </DialogContent>
            </Dialog>

            <ConfirmDialog open={sectionToDelete !== null} onOpenChange={(open) => !open && setSectionToDelete(null)}
                title="Delete this section?" description={`"${sectionToDelete?.section_heading}" is deleted for good.`}
                confirmLabel="Delete section" destructive
                onConfirm={async () => {
                    await deleteSection(sectionToDelete!.section_id);
                    queryClient.invalidateQueries({ queryKey: ['sections', bookId] });
                    toast({ title: 'Section deleted' });
                }} />

            <PageHeader title={isLoadingBook ? <Skeleton className="h-9 w-64" /> : `${book?.book_name ?? "Book"}, chapter ${chapterId}`} description="The sections of this chapter."
                actions={<Button onClick={handleCreate}><PlusCircle className="mr-2 h-4 w-4" /> Add Section</Button>} />

            <DataTable
                rows={chapterSections}
                columns={columns}
                getRowId={(section) => String(section.section_id)}
                rowAction={(section) => () => router.push(sectionPath(section))}
                loading={sections.isPending}
                error={sections.error?.message}
                onRetry={sections.refetch}
                searchText={(section) => section.section_heading}
                searchPlaceholder="Search by heading"
                emptyTitle="No sections yet"
                emptyDescription="Use Add Section to add the first one."
            />
        </div>
    );
}
