
"use client";

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from '@/hooks/use-toast';
import { DataTable, PageHeader, type DataTableColumn } from '@/components/admin/ui';
import { PlusCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getBooks, createBook } from '@/lib/actions/books';
import type { Book, CreateBookPayload } from '@/lib/types';
import { useAuth } from '@/contexts/AuthContext';
import Link from 'next/link';
import { useRouter } from 'next/navigation';


const bookFormSchema = z.object({
  book_name: z.string().min(3, "Book name must be at least 3 characters."),
  author: z.string().min(3, "Author name must be at least 3 characters."),
});

type BookFormValues = z.infer<typeof bookFormSchema>;

const BookForm = ({ onClose }: { onClose: () => void; }) => {
    const queryClient = useQueryClient();
    const { user } = useAuth();

    const form = useForm<BookFormValues>({
        resolver: zodResolver(bookFormSchema),
        defaultValues: { book_name: '', author: '' }
    });

    const mutation = useMutation({
        mutationFn: (data: CreateBookPayload) => createBook(data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['books'] });
            toast({ title: 'Success', description: 'Book created successfully.' });
            onClose();
        },
        onError: (error: Error) => {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        }
    });

    const onSubmit = (data: BookFormValues) => {
        if (!user?.username) {
            toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in.' });
            return;
        }
        const payload: CreateBookPayload = {
            ...data,
            created_by: user.username,
            update_by: user.username,
        };
        mutation.mutate(payload);
    };

    return (
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
                <Label htmlFor="book_name">Book Name</Label>
                <Input id="book_name" {...form.register('book_name')} />
                {form.formState.errors.book_name && <p className="text-sm text-destructive">{form.formState.errors.book_name.message}</p>}
            </div>
             <div className="space-y-2">
                <Label htmlFor="author">Author</Label>
                <Input id="author" {...form.register('author')} />
                {form.formState.errors.author && <p className="text-sm text-destructive">{form.formState.errors.author.message}</p>}
            </div>
            <DialogFooter>
                <DialogClose asChild>
                    <Button type="button" variant="outline" disabled={mutation.isPending}>Cancel</Button>
                </DialogClose>
                <Button type="submit" disabled={mutation.isPending}>
                    {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Create Book
                </Button>
            </DialogFooter>
        </form>
    )
}


const bookPath = (book: Book) => `/admin/manage/books/${book.book_id}`;

const COLUMNS: DataTableColumn<Book>[] = [
    { key: "id", header: "#", cell: (book) => <span className="text-muted-foreground">{book.book_id}</span>, sortValue: (book) => Number(book.book_id) },
    {
        key: "name", header: "Book name", sortValue: (book) => book.book_name,
        cell: (book) => <Link href={bookPath(book)} className="font-medium hover:text-primary hover:underline">{book.book_name}</Link>,
    },
    { key: "author", header: "Author", cell: (book) => book.author, sortValue: (book) => book.author },
    { key: "created", header: "Created", cell: (book) => <span className="whitespace-nowrap">{book.created_at?.slice(0, 10)}</span>, sortValue: (book) => book.created_at },
];

export default function BooksManagementPage() {
    const [isFormOpen, setIsFormOpen] = useState(false);
    const router = useRouter();
    const books = useQuery<Book[]>({
        queryKey: ['books'],
        queryFn: getBooks,
    });

    return (
        <div className="p-4 md:p-8 space-y-8 pb-20">
             <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Add New Book</DialogTitle>
                        <DialogDescription>Fill in the details for the new book.</DialogDescription>
                    </DialogHeader>
                    <BookForm onClose={() => setIsFormOpen(false)} />
                </DialogContent>
            </Dialog>

            <PageHeader title="Books" description="The books of the BNF and their chapters."
                actions={<Button onClick={() => setIsFormOpen(true)}><PlusCircle className="mr-2 h-4 w-4" /> Add Book</Button>} />

            <DataTable
                rows={books.data}
                columns={COLUMNS}
                getRowId={(book) => String(book.book_id)}
                rowAction={(book) => () => router.push(bookPath(book))}
                loading={books.isPending}
                error={books.error?.message}
                onRetry={books.refetch}
                searchText={(book) => `${book.book_name} ${book.author}`}
                searchPlaceholder="Search by name or author"
                emptyTitle="No books yet"
                emptyDescription="Use Add Book to add the first one."
            />
        </div>
    );
}
