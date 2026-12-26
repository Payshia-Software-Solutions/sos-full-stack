
"use client";

import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getCourses } from '@/lib/actions/courses';
import { getStudentsByCourseCode } from '@/lib/actions/delivery';
import { getUserCertificatePrintStatus, generateCertificate } from '@/lib/actions/certificates';
import type { Course, StudentInBatch, UserCertificatePrintStatus } from '@/lib/types';

import { Card } from '@/components/ui/card';
import { DataTable, EmptyState, PageHeader, RowButton, RowButtons, type DataTableColumn } from '@/components/admin/ui';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Award, Database, Eye, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import Link from 'next/link';

type RowProps = { student: StudentInBatch; course: Course };

/** The cells of a row share one request, and only the page on screen is loaded. */
const useCertificateStatus = ({ student, course }: RowProps) => {
  const status = useQuery<{ certificateStatus: UserCertificatePrintStatus[] }>({
    queryKey: ['userCertificateStatus', student.username],
    queryFn: () => getUserCertificatePrintStatus(student.username),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
  const certificate = status.data?.certificateStatus?.find((c) => c.course_code === course.courseCode && c.type === 'Certificate');
  return { ...status, certificate };
};

function CertificateId(props: RowProps) {
  const { certificate, isPending, isError } = useCertificateStatus(props);
  if (isPending) return <Skeleton className="h-4 w-24 max-md:ml-auto" />;
  if (isError) return <span className="text-muted-foreground">Not loaded</span>;
  return certificate ? certificate.certificate_id : <span className="text-muted-foreground">None</span>;
}

function CertificateActions(props: RowProps) {
  const { student, course } = props;
  const { user } = useAuth();
  const { data, certificate, isPending, isError, refetch } = useCertificateStatus(props);
  const [showData, setShowData] = useState(false);
  const generate = useMutation({
    mutationFn: generateCertificate,
    onSuccess: ({ certificate_id }) => {
      toast({ title: 'Certificate generated', description: `${certificate_id} for ${student.full_name}.` });
      refetch();
    },
    onError: (error: Error) => toast({ variant: 'destructive', title: 'Could not generate the certificate', description: error.message }),
  });

  const handleGenerate = () => {
    if (!user?.username) {
      toast({ variant: 'destructive', title: 'Sign in again', description: 'Could not identify the current user.' });
      return;
    }
    generate.mutate({
      student_number: student.username,
      print_status: "0",
      print_by: user.username,
      type: "Certificate",
      parentCourseCode: parseInt(course.id, 10),
      referenceId: 0,
      course_code: course.courseCode,
      source: "batch_generation",
    });
  };

  return (
    <RowButtons>
      <RowButton label={`Raw data of ${student.username}`} icon={Database} onClick={() => setShowData(true)} disabled={isPending} />
      {certificate ? (
        <Button asChild size="sm" variant="outline" className="h-7 w-28 max-md:h-9">
          <Link href={`/print/certificate/${certificate.certificate_id}?doc_type=Certificate&student_number=${encodeURIComponent(student.username)}&course_code=${encodeURIComponent(course.courseCode)}`} target="_blank">
            <Eye className="mr-2 h-4 w-4" />View
          </Link>
        </Button>
      ) : (
        // Not while the status is unknown: the student may already have a certificate
        <Button size="sm" className="h-7 w-28 max-md:h-9" onClick={handleGenerate} disabled={isPending || isError || generate.isPending}>
          {generate.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Award className="mr-2 h-4 w-4" />}Generate
        </Button>
      )}
      <Dialog open={showData} onOpenChange={setShowData}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Certificate data of {student.username}</DialogTitle>
            <DialogDescription>What the server returned.</DialogDescription>
          </DialogHeader>
          <pre className="max-h-[60vh] overflow-auto rounded-md bg-muted p-4 text-left text-xs">{JSON.stringify(data, null, 2)}</pre>
        </DialogContent>
      </Dialog>
    </RowButtons>
  );
}

export default function GenerateCertificateBatchPage() {
  const [courseId, setCourseId] = useState('');
  const { data: courses } = useQuery<Course[]>({ queryKey: ['coursesForCertGen'], queryFn: getCourses, staleTime: 1000 * 60 * 10 });
  const course = courses?.find((c) => c.id === courseId);
  const students = useQuery<StudentInBatch[]>({
    queryKey: ['studentsByBatch', course?.courseCode],
    queryFn: () => getStudentsByCourseCode(course!.courseCode),
    enabled: !!course,
  });

  const columns: DataTableColumn<StudentInBatch>[] = course ? [
    { key: 'student', header: 'Student', cell: (student) => <span className="font-medium">{student.username}</span>, sortValue: (student) => student.username },
    { key: 'name', header: 'Full name', cell: (student) => student.full_name, sortValue: (student) => student.full_name },
    { key: 'certificate', header: 'Certificate ID', cell: (student) => <CertificateId student={student} course={course} /> },
    { key: 'actions', header: 'Actions', align: 'right', cell: (student) => <CertificateActions student={student} course={course} /> },
  ] : [];

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Generate Certificates" description="Make the certificates of a batch, one student at a time. This page does not check if the student has finished the course."
        actions={
          <Select value={courseId} onValueChange={setCourseId}>
            <SelectTrigger className="w-72" aria-label="Batch"><SelectValue placeholder="Select a batch" /></SelectTrigger>
            <SelectContent>
              {courses?.map((c) => <SelectItem key={c.id} value={c.id}>{c.name} ({c.courseCode})</SelectItem>)}
            </SelectContent>
          </Select>
        } />
      {course ? (
        <DataTable
          key={course.id}
          rows={students.data}
          columns={columns}
          getRowId={(student) => String(student.student_course_id)}
          loading={students.isPending}
          error={students.error?.message}
          onRetry={students.refetch}
          searchText={(student) => `${student.username} ${student.full_name}`}
          searchPlaceholder="Search by student number or name"
          pageSize={25}
          emptyTitle="No students in this batch"
        />
      ) : (
        <Card><EmptyState title="Select a batch" description="Its students show here." /></Card>
      )}
    </div>
  );
}
