"use client";

import { useQuery } from "@tanstack/react-query";
import { ActivationReport } from "@/components/admin/ActivationReport";
import { RegistrationsTable } from "@/components/admin/RegistrationsTable";
import { PageHeader } from "@/components/admin/ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LMS_API_URL } from "@/lib/config";

/** Every batch, newest first. */
const fetchBatches = async (): Promise<any[]> => {
  const res = await fetch(`${LMS_API_URL}/course`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  // An object keyed by course code
  return Object.values<any>((await res.json()) ?? {}).sort((a, b) => b.id - a.id);
};

export default function AccountActivationPage() {
  const { data: courses = [] } = useQuery({ queryKey: ["registration-batches"], queryFn: fetchBatches, staleTime: 5 * 60 * 1000 });

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="Account Activation" description="Check new registrations and activate student accounts." />

      <Tabs defaultValue="pending">
        <TabsList className="grid w-full grid-cols-3 md:w-[480px]">
          <TabsTrigger value="pending">Pending</TabsTrigger>
          <TabsTrigger value="approved">Activated</TabsTrigger>
          <TabsTrigger value="report">Report</TabsTrigger>
        </TabsList>
        <TabsContent value="pending" className="mt-6"><RegistrationsTable status="Not_Approved" courses={courses} /></TabsContent>
        <TabsContent value="approved" className="mt-6"><RegistrationsTable status="Approved" courses={courses} /></TabsContent>
        <TabsContent value="report" className="mt-6"><ActivationReport /></TabsContent>
      </Tabs>
    </div>
  );
}
