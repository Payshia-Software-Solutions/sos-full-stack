
"use client";

import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { DataTable, PageHeader, type DataTableColumn } from '@/components/admin/ui';
import { Send, Loader2, PartyPopper } from 'lucide-react';
import { getAllUserFullDetails } from '@/lib/actions/users';
import type { UserFullDetails } from '@/lib/types';
import { format, parseISO, isValid, getDayOfYear, addDays, subDays } from 'date-fns';
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";


type Tab = 'recent' | 'today' | 'upcoming';

export default function BirthdayWishesPage() {
    const [isSendingAll, setIsSendingAll] = useState(false);
    const [sentWishes, setSentWishes] = useState<Set<string>>(new Set());
    const [activeTab, setActiveTab] = useState<Tab>('today');

    const query = useQuery<UserFullDetails[]>({
        queryKey: ['allStudentDetailsForBirthday'],
        queryFn: getAllUserFullDetails,
        staleTime: 1000 * 60 * 60, // Cache for 1 hour
    });

    const students = query.data;
    const lists: Record<Tab, UserFullDetails[]> = useMemo(() => {
        if (!students) return { today: [], recent: [], upcoming: [] };

        const allBirthdays: { student: UserFullDetails, date: Date, dayOfYear: number }[] = students
            .map(student => {
                if (!student.birth_day || student.birth_day === "0000-00-00") return null;
                const date = parseISO(student.birth_day);
                if (!isValid(date)) return null;
                return { student, date, dayOfYear: getDayOfYear(date) };
            })
            .filter(Boolean) as { student: UserFullDetails, date: Date, dayOfYear: number }[];

        const now = new Date();
        const todayDayOfYear = getDayOfYear(now);
        
        const todayList = allBirthdays.filter(b => b.date.getMonth() === now.getMonth() && b.date.getDate() === now.getDate());

        // For recent/upcoming, we use day of year to handle year-end wraparound
        const sevenDaysAgo = getDayOfYear(subDays(now, 7));
        const sevenDaysHence = getDayOfYear(addDays(now, 7));

        const recentList = allBirthdays.filter(b => {
             if (b.dayOfYear === todayDayOfYear) return false; // Exclude today
             if (sevenDaysAgo < sevenDaysHence) { // Not wrapping around year-end
                return b.dayOfYear >= sevenDaysAgo && b.dayOfYear < todayDayOfYear;
             } else { // Wraps around year-end (e.g., today is Jan 3)
                 return b.dayOfYear >= sevenDaysAgo || b.dayOfYear < todayDayOfYear;
             }
        }).sort((a,b) => b.dayOfYear - a.dayOfYear);

        const upcomingList = allBirthdays.filter(b => {
            if (b.dayOfYear === todayDayOfYear) return false; // Exclude today
            if (todayDayOfYear < sevenDaysHence) { // Not wrapping around year-end
                return b.dayOfYear > todayDayOfYear && b.dayOfYear <= sevenDaysHence;
            } else { // Wraps around year-end
                return b.dayOfYear > todayDayOfYear || b.dayOfYear <= sevenDaysHence;
            }
        }).sort((a,b) => a.dayOfYear - b.dayOfYear);

        return {
            today: todayList.map(b => b.student),
            recent: recentList.map(b => b.student),
            upcoming: upcomingList.map(b => b.student),
        };

    }, [students]);

    const handleSendWish = (studentId: string) => {
        // Mock sending wish
        setTimeout(() => {
             setSentWishes(prev => new Set(prev).add(studentId));
             toast({ title: 'Wish Sent!', description: `Birthday greeting sent to student ${studentId}.` });
        }, 500);
    };

    const handleSendAll = (students: UserFullDetails[]) => {
        setIsSendingAll(true);
        const toSend = students.filter(s => !sentWishes.has(s.id));
        
        setTimeout(() => {
            const newSent = new Set(sentWishes);
            toSend.forEach(s => newSent.add(s.id));
            setSentWishes(newSent);
            setIsSendingAll(false);
            toast({ title: `Wishes Sent!`, description: `Sent ${toSend.length} birthday greetings.` });
        }, 1500);
    };


    const columns: DataTableColumn<UserFullDetails>[] = [
        { key: 'name', header: 'Student', cell: (student) => <span className="font-medium">{student.full_name}</span>, sortValue: (student) => student.full_name },
        { key: 'username', header: 'Student number', cell: (student) => student.username, sortValue: (student) => student.username },
        { key: 'birthday', header: 'Birthday', cell: (student) => format(parseISO(student.birth_day), 'MMMM do') },
        ...(activeTab === 'today' ? [{
            key: 'actions', header: 'Actions', align: 'right' as const,
            cell: (student: UserFullDetails) => (
                <Button size="sm" variant="outline" className="h-7 max-md:h-9" onClick={() => handleSendWish(student.id)} disabled={sentWishes.has(student.id)}>
                    <Send className="mr-2 h-4 w-4" />{sentWishes.has(student.id) ? 'Sent' : 'Send wish'}
                </Button>
            ),
        }] : []),
    ];

    return (
        <div className="space-y-8 p-4 pb-20 md:p-8">
            <PageHeader title="Birthday Wishes" description="Students whose birthday is today, was in the last 7 days, or comes in the next 7." />
            <Tabs value={activeTab} onValueChange={(tab) => setActiveTab(tab as Tab)}>
                <TabsList>
                    <TabsTrigger value="recent">Recent ({lists.recent.length})</TabsTrigger>
                    <TabsTrigger value="today">Today ({lists.today.length})</TabsTrigger>
                    <TabsTrigger value="upcoming">Upcoming ({lists.upcoming.length})</TabsTrigger>
                </TabsList>
            </Tabs>
            <DataTable
                key={activeTab}
                rows={students && lists[activeTab]}
                columns={columns}
                getRowId={(student) => String(student.id)}
                loading={query.isPending}
                error={query.error?.message}
                onRetry={query.refetch}
                searchText={(student) => `${student.username} ${student.full_name}`}
                searchPlaceholder="Search by student number or name"
                toolbar={(matching) => activeTab === 'today' && (
                    <Button size="sm" className="h-9" onClick={() => handleSendAll(matching)} disabled={isSendingAll || matching.length === 0}>
                        {isSendingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PartyPopper className="mr-2 h-4 w-4" />}Send to all
                    </Button>
                )}
                emptyTitle="No birthdays"
            />
        </div>
    );
}
