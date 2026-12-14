"use client";

import { useState, useMemo, useEffect, useCallback, useDeferredValue, memo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getConvocationNameRows, getLatestConvocationNameRows, getConvocationCeremonies, updateCertificateName, sendCertificateNameSms, type ConvocationNameRow } from '@/lib/actions/certificates';
import type { ConvocationCeremony } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/hooks/use-toast';
import { useIsMobile } from '@/hooks/use-mobile';
import { Search, Save, Loader2, AlertTriangle, Send } from 'lucide-react';
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const ITEMS_PER_PAGE = 25;
const CERT_NAME_LIMIT = 30;

type NameField = 'name_on_certificate' | 'name_with_initials';
type SaveName = (studentNumber: string, field: NameField, value: string) => Promise<boolean>;
type SendSms = (row: ConvocationNameRow) => Promise<void>;

/**
 * One editable name. Keeps its own draft and saving state, so typing or saving
 * re-renders only this cell, never the whole list.
 */
const EditableCell = memo(function EditableCell({ studentNumber, value, field, onSave }: {
    studentNumber: string; value: string | null | undefined; field: NameField; onSave: SaveName;
}) {
    const original = value ?? '';
    const [name, setName] = useState(original);
    const [saving, setSaving] = useState(false);

    // A saved or refetched value replaces the draft.
    useEffect(() => { setName(original); }, [original]);

    const isDirty = name !== original;
    const isOverLimit = field === 'name_on_certificate' && name.length > CERT_NAME_LIMIT;

    const handleSave = async () => {
        if (!isDirty || saving) return;
        setSaving(true);
        await onSave(studentNumber, field, name);
        setSaving(false);
    };

    return (
        <div>
            <div className="flex items-center gap-2">
                <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); }}
                    className={cn("flex-grow", isOverLimit && "border-amber-500 focus-visible:ring-amber-500 text-amber-700")}
                    disabled={saving}
                />
                <Button
                    size="icon"
                    onClick={handleSave}
                    disabled={!isDirty || saving}
                    aria-label={`Save ${field === 'name_with_initials' ? 'name with initials' : 'name on certificate'} for ${studentNumber}`}
                >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                </Button>
            </div>
            {isOverLimit && (
                <p className="text-xs text-amber-600 mt-1.5 flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Warning: Name exceeds {CERT_NAME_LIMIT} characters ({name.length}/{CERT_NAME_LIMIT}).
                </p>
            )}
        </div>
    );
});

/** SMS button and its confirm dialog. Defined at module level so rows keep their identity between renders. */
const SmsButton = memo(function SmsButton({ row, onSend }: { row: ConvocationNameRow; onSend: SendSms }) {
    const [sending, setSending] = useState(false);
    const send = async () => {
        setSending(true);
        await onSend(row);
        setSending(false);
    };

    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button variant="outline" size="icon" disabled={!row.telephone_1 || sending} aria-label={`Send SMS to ${row.student_number}`}>
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Confirm SMS</AlertDialogTitle>
                    <AlertDialogDescription asChild>
                        <div>
                            <p>This will send the certificate name to the student.</p>
                            <div className="mt-4 space-y-1 text-sm text-foreground">
                                <p><strong>Student:</strong> {row.student_number}</p>
                                <p><strong>Phone:</strong> {row.telephone_1}</p>
                                <p><strong>Name:</strong> {row.name_on_certificate}</p>
                            </div>
                        </div>
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={send}>Send SMS</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
});

type RowProps = { row: ConvocationNameRow; onSave: SaveName; onSend: SendSms };

const DesktopRow = memo(function DesktopRow({ row, onSave, onSend }: RowProps) {
    return (
        <TableRow>
            <TableCell className="font-medium">{row.student_number}</TableCell>
            <TableCell><EditableCell studentNumber={row.student_number} value={row.name_on_certificate} field="name_on_certificate" onSave={onSave} /></TableCell>
            <TableCell><EditableCell studentNumber={row.student_number} value={row.name_with_initials} field="name_with_initials" onSave={onSave} /></TableCell>
            <TableCell className="text-center"><SmsButton row={row} onSend={onSend} /></TableCell>
        </TableRow>
    );
});

const MobileRow = memo(function MobileRow({ row, onSave, onSend }: RowProps) {
    return (
        <div className="p-4 border rounded-lg space-y-3 bg-muted/30">
            <div>
                <p className="text-sm text-muted-foreground">Student Number</p>
                <p className="font-medium">{row.student_number}</p>
            </div>
            <div>
                <p className="text-sm text-muted-foreground mb-1">Name on Certificate</p>
                <EditableCell studentNumber={row.student_number} value={row.name_on_certificate} field="name_on_certificate" onSave={onSave} />
            </div>
            <div>
                <p className="text-sm text-muted-foreground mb-1">Name with Initials</p>
                <EditableCell studentNumber={row.student_number} value={row.name_with_initials} field="name_with_initials" onSave={onSave} />
            </div>
            <div className="flex items-center justify-between pt-2 border-t mt-3">
                <p className="text-sm text-muted-foreground">Send Name via SMS</p>
                <SmsButton row={row} onSend={onSend} />
            </div>
        </div>
    );
});

export default function ConvocationNameEditsPage() {
    const { user } = useAuth();
    const username = user?.username;
    const queryClient = useQueryClient();
    const isMobile = useIsMobile();
    const [searchTerm, setSearchTerm] = useState('');
    // Filtering runs on the deferred value, so typing in the search box never waits on the list.
    const deferredSearch = useDeferredValue(searchTerm);
    const [currentPage, setCurrentPage] = useState(1);
    // '' until the user picks one: then the page shows the convocation held last.
    const [pickedId, setPickedId] = useState<string>('');

    // The dropdown list and the latest convocation's names load in parallel.
    const { data: ceremonies } = useQuery<ConvocationCeremony[]>({
        queryKey: ['convocationCeremonies'],
        queryFn: getConvocationCeremonies,
        staleTime: 1000 * 60 * 10,
    });
    const latest = useQuery({
        queryKey: ['convocationNameRows', 'latest'],
        queryFn: getLatestConvocationNameRows,
        staleTime: 1000 * 60 * 5,
    });
    const latestId = latest.data?.convocation_id != null ? String(latest.data.convocation_id) : '';
    const convocationId = pickedId || latestId;
    const usingLatest = !pickedId || pickedId === latestId;

    const picked = useQuery<ConvocationNameRow[]>({
        queryKey: ['convocationNameRows', pickedId],
        queryFn: () => getConvocationNameRows(pickedId),
        enabled: !!pickedId && !usingLatest,
        staleTime: 1000 * 60 * 5,
    });

    const rows = usingLatest ? latest.data?.rows : picked.data;
    const active = usingLatest ? latest : picked;
    const isLoading = active.isLoading;
    const isError = active.isError;
    const error = active.error as Error | null;
    const setConvocationId = setPickedId;

    // Stable callbacks: memoized rows only re-render when their own data changes.
    const saveName = useCallback<SaveName>(async (studentNumber, field, value) => {
        if (!username) return false;
        try {
            await updateCertificateName({ student_number: studentNumber, [field]: value, updated_by: username });
            // Names live on the student profile, so update every booking of that student.
            const patch = (list?: ConvocationNameRow[]) =>
                list?.map(r => (r.student_number === studentNumber ? { ...r, [field]: value } : r));
            queryClient.setQueryData<Awaited<ReturnType<typeof getLatestConvocationNameRows>>>(
                ['convocationNameRows', 'latest'], (old) => (old ? { ...old, rows: patch(old.rows) ?? [] } : old)
            );
            queryClient.setQueriesData<ConvocationNameRow[]>(
                { predicate: q => q.queryKey[0] === 'convocationNameRows' && q.queryKey[1] !== 'latest' },
                (old) => patch(old) ?? old
            );
            toast({ title: 'Success!', description: `Successfully updated name for ${studentNumber}.` });
            return true;
        } catch (e) {
            toast({ variant: 'destructive', title: 'Update Failed', description: `Could not update name for ${studentNumber}: ${(e as Error).message}` });
            return false;
        }
    }, [username, queryClient]);

    const sendSms = useCallback<SendSms>(async (row) => {
        try {
            await sendCertificateNameSms({ mobile: row.telephone_1!, studentNameOnCertificate: row.name_on_certificate, studenNumber: row.student_number });
            toast({ title: 'SMS Sent!', description: `Message sent to ${row.student_number} successfully.` });
        } catch (e) {
            toast({ variant: 'destructive', title: 'SMS Failed', description: `Could not send SMS to ${row.student_number}: ${(e as Error).message}` });
        }
    }, []);

    // Lower-case search text built once per data load, not on every keystroke.
    const searchIndex = useMemo(
        () => (rows ?? []).map(r => [r, `${r.student_number ?? ''}\u0000${r.name_on_certificate ?? ''}\u0000${r.name_with_initials ?? ''}`.toLowerCase()] as const),
        [rows]
    );

    const filteredRows = useMemo(() => {
        const q = deferredSearch.trim().toLowerCase();
        if (!q) return rows ?? [];
        return searchIndex.filter(([, text]) => text.includes(q)).map(([r]) => r);
    }, [rows, searchIndex, deferredSearch]);

    useEffect(() => { setCurrentPage(1); }, [deferredSearch, convocationId]);

    const totalPages = Math.ceil(filteredRows.length / ITEMS_PER_PAGE);
    const paginatedRows = useMemo(
        () => filteredRows.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE),
        [filteredRows, currentPage]
    );

    const handlePageInputChange = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== 'Enter') return;
        const pageNum = parseInt(e.currentTarget.value, 10);
        if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
            setCurrentPage(pageNum);
        } else {
            toast({ variant: 'destructive', title: 'Invalid Page Number', description: `Please enter a number between 1 and ${totalPages}.` });
        }
    };

    const emptyText = 'No records found matching your search.';

    return (
        <div className="p-4 md:p-8 space-y-6 pb-20">
            <header>
                <h1 className="text-3xl font-headline font-semibold">Convocation Name Edits</h1>
                <p className="text-muted-foreground">Pick a convocation, then update each student&apos;s name on certificate and name with initials. Changes are saved per field.</p>
            </header>
            <Card className="shadow-lg">
                <CardHeader>
                    <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
                        <div>
                            <CardTitle>Convocation Records</CardTitle>
                            <CardDescription>
                                Showing {paginatedRows.length} of {filteredRows.length} records.
                            </CardDescription>
                        </div>
                        <div className="flex flex-col md:flex-row gap-2 w-full md:w-auto">
                            <Select value={convocationId} onValueChange={setConvocationId}>
                                <SelectTrigger className="w-full md:w-[260px]">
                                    <SelectValue placeholder="Select convocation" />
                                </SelectTrigger>
                                <SelectContent>
                                    {ceremonies?.map(c => (
                                        <SelectItem key={c.id} value={String(c.id)}>{c.convocation_name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <div className="relative w-full md:w-auto md:max-w-xs">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Search by student number or name..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="pl-10"
                                />
                            </div>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="space-y-3">
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-64 w-full" />
                        </div>
                    ) : isError ? (
                        <p className="text-destructive">Could not load the name list: {error?.message}</p>
                    ) : isMobile ? (
                        /* Only one layout is mounted, so each row's inputs exist once. */
                        <div className="space-y-4">
                            {paginatedRows.length > 0
                                ? paginatedRows.map(row => <MobileRow key={row.registration_id} row={row} onSave={saveName} onSend={sendSms} />)
                                : <div className="text-center h-24 flex items-center justify-center"><p>{emptyText}</p></div>}
                        </div>
                    ) : (
                        <div className="relative w-full overflow-auto border rounded-lg">
                            <Table>
                                <TableHeader className="sticky top-0 bg-muted/50 z-10">
                                    <TableRow>
                                        <TableHead className="w-[150px]">Student Number</TableHead>
                                        <TableHead>Name on Certificate</TableHead>
                                        <TableHead>Name with Initials</TableHead>
                                        <TableHead className="w-[100px] text-center">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {paginatedRows.length > 0
                                        ? paginatedRows.map(row => <DesktopRow key={row.registration_id} row={row} onSave={saveName} onSend={sendSms} />)
                                        : <TableRow><TableCell colSpan={4} className="text-center h-24">{emptyText}</TableCell></TableRow>}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
                <CardFooter className="flex items-center justify-center space-x-2 pt-4">
                    <Button variant="outline" size="sm" onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} disabled={currentPage === 1}>
                        Previous
                    </Button>
                    <div className="flex items-center justify-center text-sm font-medium">
                        Page
                        <Input
                            key={currentPage}
                            type="number"
                            defaultValue={currentPage}
                            onKeyDown={handlePageInputChange}
                            className="h-8 w-[200px] mx-2 text-center"
                        />
                        of {totalPages || 1}
                    </div>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                        disabled={currentPage === totalPages || totalPages === 0}
                    >
                        Next
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
}
