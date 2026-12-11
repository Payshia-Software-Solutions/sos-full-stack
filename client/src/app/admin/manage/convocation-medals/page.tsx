'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MedalRulesSection } from '@/components/admin/convocation/MedalRulesSection';
import { FinalReportButton } from '@/components/admin/convocation/FinalReportButton';
import { FinalizeListButton } from '@/components/admin/convocation/FinalizeListButton';
import { getConvocationCeremonies } from '@/lib/actions/certificates';
import type { ConvocationCeremony } from '@/lib/types';

/** Convocation medals: per-convocation auto medal rules, mode, generate and report. */
export default function ConvocationMedalsPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const ceremonyId = searchParams.get('ceremonyId') || '';

    const { data: ceremonies, isLoading } = useQuery<ConvocationCeremony[]>({
        queryKey: ['convocationCeremonies'],
        queryFn: getConvocationCeremonies,
    });

    // Default to the newest ceremony when none is chosen
    useEffect(() => {
        if (!ceremonyId && ceremonies && ceremonies.length > 0) {
            const newest = [...ceremonies].sort((a, b) => Number(b.id) - Number(a.id))[0];
            router.replace(`/admin/manage/convocation-medals?ceremonyId=${newest.id}`);
        }
    }, [ceremonyId, ceremonies, router]);

    return (
        <div className="p-4 md:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <Button asChild variant="ghost" size="icon">
                        <Link href="/admin/manage/convocation-ceremonies"><ArrowLeft className="h-4 w-4" /></Link>
                    </Button>
                    <div>
                        <h1 className="text-2xl font-bold">Convocation Medals</h1>
                        <p className="text-muted-foreground text-sm">Auto medal rules, generate and medal report for each convocation.</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Label className="text-sm">Convocation</Label>
                    <Select
                        value={ceremonyId}
                        onValueChange={id => router.push(`/admin/manage/convocation-medals?ceremonyId=${id}`)}
                        disabled={isLoading}
                    >
                        <SelectTrigger className="w-72 h-10"><SelectValue placeholder="Select convocation" /></SelectTrigger>
                        <SelectContent>
                            {(ceremonies || []).map(c => (
                                <SelectItem key={c.id} value={String(c.id)}>{c.convocation_name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    {ceremonyId && (
                        <FinalReportButton
                            convocationId={ceremonyId}
                            sessionCount={Number(ceremonies?.find(c => String(c.id) === ceremonyId)?.session_count) || 1}
                            size="default"
                        />
                    )}
                    {ceremonyId && (
                        <FinalizeListButton
                            convocationId={ceremonyId}
                            finalizedAt={ceremonies?.find(c => String(c.id) === ceremonyId)?.list_finalized_at}
                            size="default"
                        />
                    )}
                </div>
            </div>
            {ceremonyId && <MedalRulesSection key={ceremonyId} convocationId={ceremonyId} />}
        </div>
    );
}
