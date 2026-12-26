'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { AuthLayout, AuthTitle } from '@/components/auth/AuthLayout';
import { NewPasswordForm } from '@/components/auth/NewPasswordForm';
import { Button } from '@/components/ui/button';
import { checkLink, problemText } from '@/lib/password-reset';

const Checking = () => (
  <p role="status" className="flex items-center gap-3 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin text-primary" />Checking your link...</p>
);

function ResetPassword() {
  const token = useSearchParams().get('token') || '';
  const [studentNumber, setStudentNumber] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    setStudentNumber(null);
    setError(token ? '' : 'This link is not complete. Ask for a code to choose a new password.');
    if (token) {
      checkLink(token).then(
        (found) => { if (isCurrent) setStudentNumber(found); },
        (problem) => { if (isCurrent) setError(problemText(problem, 'This link does not work any more.')); }
      );
    }
    return () => { isCurrent = false; };
  }, [token]);

  if (error) {
    return (
      <div role="alert">
        <AuthTitle title="This link does not work">{error}</AuthTitle>
        <Button asChild className="mt-8 h-12 w-full text-base font-semibold"><Link href="/forgot-password">Get a code by SMS</Link></Button>
      </div>
    );
  }
  if (studentNumber === null) return <Checking />;
  return <NewPasswordForm token={token} studentNumber={studentNumber} />;
}

export default function ResetPasswordPage() {
  return (
    <AuthLayout>
      <Suspense fallback={<Checking />}><ResetPassword /></Suspense>
      <div className="mt-6 border-t pt-4 text-sm text-muted-foreground">
        <Link href="/login" className="inline-flex items-center py-2 hover:text-foreground hover:underline"><ArrowLeft className="mr-2 h-4 w-4" />Back to log in</Link>
      </div>
    </AuthLayout>
  );
}
