"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { FOLLOW_UP_KEY, getFollowUp } from "@/lib/actions/student-follow-up";
import { getStudentProgress } from "@/lib/actions/student-progress";
import { timeLoad } from "@/lib/load-time";
import { followUpRows } from "@/lib/student-follow-up";
import { progressRows } from "@/lib/student-progress";

export const FOLLOW_UP_LOAD_KEY = "student-follow-up-progress";

/** The assignments and the real progress of those students, shared by the list and the page of one student. */
export function useStudentFollowUp() {
  const [today] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const followUp = useQuery({ queryKey: FOLLOW_UP_KEY, queryFn: getFollowUp, staleTime: 60_000, retry: 1 });
  const active = useMemo(() => followUp.data?.assignments.filter(({ ended_at }) => !ended_at) ?? [], [followUp.data]);
  // A new assignment needs the records of that student too; a call does not
  const students = useMemo(() => [...new Set(active.map(({ number }) => number))].sort().join(","), [active]);
  const progress = useQuery({
    queryKey: [FOLLOW_UP_LOAD_KEY, students], queryFn: () => timeLoad(FOLLOW_UP_LOAD_KEY, () => getStudentProgress(true)),
    enabled: students !== "", staleTime: 5 * 60_000, retry: false, refetchOnWindowFocus: false,
  });
  const rows = useMemo(
    () => (progress.data ? followUpRows(progressRows(progress.data.data, progress.data.work, today), active, today) : []),
    [progress.data, active, today],
  );
  return {
    today, rows, data: followUp.data,
    loading: !followUp.data || (students !== "" && !progress.data),
    refreshing: followUp.isFetching || progress.isFetching,
    error: followUp.error ?? progress.error,
    refresh: () => { followUp.refetch(); if (students) progress.refetch(); },
  };
}
