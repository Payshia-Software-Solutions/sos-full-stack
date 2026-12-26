"use client";

import { useParams } from "next/navigation";
import { GradeSubmission } from "@/components/admin/winpharma/GradeSubmission";

export default function GradeWinPharmaSubmissionPage() {
  const { id } = useParams<{ id: string }>();
  return <GradeSubmission submissionId={id} />;
}
