'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Award, Download, Loader2, Plus, Trash2, Wand2 } from 'lucide-react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { toast } from '@/hooks/use-toast';
import { getParentCourseList } from '@/lib/actions/courses';
import { getConvocationMedalTypes } from '@/lib/actions/certificates';
import {
    applyDefaultRules, generateMedals, getMedalReport, getMedalSettings, medalReportCsv, saveCourseRules, setMedalMode,
} from '@/lib/actions/convocation-medals';
import type { ConvocationMedalType, MedalRule, ParentCourse } from '@/lib/types';

type DraftRule = { medal_type_id: string; min_percent: string; max_percent: string };

const toDraft = (rules: MedalRule[] = []): DraftRule[] =>
    rules.map(r => ({ medal_type_id: String(r.medal_type_id), min_percent: String(r.min_percent), max_percent: String(r.max_percent) }));

function CourseRulesCard({ convocationId, course, rules, medalTypes }: {
    convocationId: string; course: ParentCourse; rules: MedalRule[]; medalTypes: ConvocationMedalType[];
}) {
    const queryClient = useQueryClient();
    const [draft, setDraft] = useState<DraftRule[]>(toDraft(rules));
    const [error, setError] = useState<string | null>(null);
    useEffect(() => setDraft(toDraft(rules)), [rules]);

    const onDone = () => {
        setError(null);
        queryClient.invalidateQueries({ queryKey: ['medalSettings', convocationId] });
        toast({ title: 'Medal rules saved', description: course.course_name });
    };
    const save = useMutation({
        mutationFn: () => saveCourseRules(convocationId, String(course.id), draft.map(d => ({
            medal_type_id: Number(d.medal_type_id), min_percent: Number(d.min_percent), max_percent: Number(d.max_percent),
        }))),
        onSuccess: onDone,
        onError: (e: Error) => setError(e.message),
    });
    const defaults = useMutation({
        mutationFn: () => applyDefaultRules(convocationId, String(course.id)),
        onSuccess: onDone,
        onError: (e: Error) => setError(e.message),
    });

    const update = (i: number, patch: Partial<DraftRule>) => setDraft(d => d.map((r, idx) => idx === i ? { ...r, ...patch } : r));
    const busy = save.isPending || defaults.isPending;

    return (
        <div className="rounded-lg border p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="font-semibold text-sm">{course.course_name}</h4>
                <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => defaults.mutate()}>Use defaults</Button>
                    <Button size="sm" disabled={busy} onClick={() => save.mutate()}>
                        {save.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Save
                    </Button>
                </div>
            </div>
            {draft.length === 0 && <p className="text-xs text-muted-foreground">No auto medals</p>}
            {draft.map((r, i) => (
                <div key={i} className="grid grid-cols-[1fr_90px_90px_auto] gap-2 items-end">
                    <div>
                        {i === 0 && <Label className="text-xs">Medal</Label>}
                        <Select value={r.medal_type_id} onValueChange={v => update(i, { medal_type_id: v })}>
                            <SelectTrigger className="h-9"><SelectValue placeholder="Medal" /></SelectTrigger>
                            <SelectContent>
                                {medalTypes.map(t => <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div>
                        {i === 0 && <Label className="text-xs">Min %</Label>}
                        <Input className="h-9" type="number" min={0} max={100} step="0.01" value={r.min_percent} onChange={e => update(i, { min_percent: e.target.value })} />
                    </div>
                    <div>
                        {i === 0 && <Label className="text-xs" title="Results up to (not including) this value; 100 includes 100">Max % (below)</Label>}
                        <Input className="h-9" type="number" min={0} max={100} step="0.01" value={r.max_percent} onChange={e => update(i, { max_percent: e.target.value })} />
                    </div>
                    <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => setDraft(d => d.filter((_, idx) => idx !== i))}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                </div>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setDraft(d => [...d, { medal_type_id: '', min_percent: '0', max_percent: '100' }])}>
                <Plus className="h-4 w-4 mr-1" />Add rule
            </Button>
            {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
    );
}

export function MedalRulesSection({ convocationId }: { convocationId: string }) {
    const queryClient = useQueryClient();
    const settings = useQuery({ queryKey: ['medalSettings', convocationId], queryFn: () => getMedalSettings(convocationId), enabled: !!convocationId });
    const courses = useQuery<ParentCourse[]>({ queryKey: ['parentCourseList'], queryFn: getParentCourseList });
    const medalTypes = useQuery<ConvocationMedalType[]>({ queryKey: ['convocationMedalTypes'], queryFn: () => getConvocationMedalTypes(false) });

    const mode = useMutation({
        mutationFn: (m: 'generate' | 'auto') => setMedalMode(convocationId, m),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['medalSettings', convocationId] }),
        onError: (e: Error) => toast({ variant: 'destructive', title: 'Could not change mode', description: e.message }),
    });
    const generate = useMutation({
        mutationFn: () => generateMedals(convocationId),
        onSuccess: r => {
            queryClient.invalidateQueries({ queryKey: ['medalSettings', convocationId] });
            toast({ title: 'Medals generated', description: `${r.inserted} auto medals for ${r.batches} batches` });
        },
        onError: (e: Error) => toast({ variant: 'destructive', title: 'Generate failed', description: e.message }),
    });
    const report = useMutation({
        mutationFn: () => getMedalReport(convocationId),
        onSuccess: rows => {
            const blob = new Blob([medalReportCsv(rows)], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `medal-report-${convocationId}.csv`;
            a.click();
            URL.revokeObjectURL(url);
        },
        onError: (e: Error) => toast({ variant: 'destructive', title: 'Report failed', description: e.message }),
    });

    const current = settings.data?.mode ?? 'generate';
    const generatedAt = settings.data?.medals_generated_at;

    return (
        <Card className="shadow-lg">
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><Award className="h-5 w-5" />Medals</CardTitle>
                <CardDescription>
                    Auto medals from each booked batch&apos;s result. A range includes its min and stops below its max
                    (75–90 means 75 up to 89.99; a max of 100 includes 100). Medals without a rule (Merit) are added by hand.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {settings.isError && <p className="text-sm text-destructive">{(settings.error as Error).message}</p>}
                <div className="flex flex-wrap items-center gap-3">
                    <Label>Mode</Label>
                    <Select value={current} onValueChange={v => mode.mutate(v as 'generate' | 'auto')} disabled={settings.isLoading || mode.isPending}>
                        <SelectTrigger className="w-56 h-9"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="generate">Generate (locked)</SelectItem>
                            <SelectItem value="auto">Auto (live)</SelectItem>
                        </SelectContent>
                    </Select>
                    {current === 'generate' && (
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button size="sm" disabled={generate.isPending}>
                                    {generate.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Wand2 className="h-4 w-4 mr-1" />}
                                    Generate medals
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Generate medals?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        Auto medals of every booking in this convocation are replaced from the current results.
                                        Merit medals and hand-edited medals are kept.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => generate.mutate()}>Generate</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                    <Button size="sm" variant="outline" disabled={report.isPending} onClick={() => report.mutate()}>
                        {report.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Download className="h-4 w-4 mr-1" />}
                        Medal report
                    </Button>
                    {current === 'generate' && (
                        <span className="text-xs text-muted-foreground">
                            {generatedAt ? `Last generated ${format(new Date(generatedAt.replace(' ', 'T')), 'yyyy-MM-dd HH:mm')}` : 'Not generated yet'}
                        </span>
                    )}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                    {(courses.data || []).map(course => (
                        <CourseRulesCard
                            key={course.id}
                            convocationId={convocationId}
                            course={course}
                            rules={settings.data?.rules?.[String(course.id)] ?? []}
                            medalTypes={medalTypes.data || []}
                        />
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}
