"use client";

import { Mail, MapPin, Phone, RefreshCw, X } from "lucide-react";
import { facts, StudentRecordTabs, useStudentRecord } from "@/components/admin/students/StudentRecord";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Everything staff need about one student, beside the page they are on. */
export function Student360Drawer({ open, onOpenChange, studentNumber, studentName }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentNumber: string;
  studentName?: string;
}) {
  const record = useStudentRecord(open ? studentNumber : "");
  const { info, refresh, refreshing } = record;
  const number = studentNumber.trim().toUpperCase();
  const student = info.data?.studentInfo;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 bg-card p-0 sm:max-w-2xl">
        <header className="space-y-2 border-b px-6 pb-4 pt-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <SheetTitle className="break-words">{student?.full_name || studentName || number}</SheetTitle>
              <SheetDescription>{facts(student || studentName ? number : null, student?.nic && `NIC ${student.nic}`) || "Student record"}</SheetDescription>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button variant="ghost" size="icon" className="h-9 w-9" onClick={refresh} disabled={refreshing} aria-label="Refresh" title="Refresh">
                <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
              </Button>
              <SheetClose asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Close" title="Close"><X className="h-4 w-4" /></Button>
              </SheetClose>
            </div>
          </div>
          <div className="flex min-h-5 flex-wrap gap-x-5 gap-y-1 text-sm">
            {info.isPending && <Skeleton className="h-4 w-72 max-w-full" />}
            {student?.telephone_1 && <a href={`tel:${student.telephone_1}`} className="inline-flex items-center gap-1.5 hover:underline"><Phone className="h-4 w-4 text-muted-foreground" />{student.telephone_1}</a>}
            {student?.e_mail && <a href={`mailto:${student.e_mail}`} className="inline-flex min-w-0 items-center gap-1.5 hover:underline"><Mail className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="break-all">{student.e_mail}</span></a>}
            {student?.city && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-muted-foreground" />{student.city}</span>}
          </div>
        </header>

        <StudentRecordTabs record={record} defaultTab="payments" fill />
      </SheetContent>
    </Sheet>
  );
}
