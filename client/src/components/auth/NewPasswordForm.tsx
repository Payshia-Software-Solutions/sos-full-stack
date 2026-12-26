'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { AuthError, AuthTitle } from '@/components/auth/AuthLayout';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { passwordProblem, problemText, saveNewPassword } from '@/lib/password-reset';

/** The last step of both password pages: choose the new password, then a way to the login. */
export function NewPasswordForm({ token, studentNumber, onNewCode }: { token: string; studentNumber: string; onNewCode?: () => void }) {
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(password, repeated);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      await saveNewPassword(token, password);
      setSaved(true);
    } catch (problem) {
      setError(problemText(problem, 'The password was not saved. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  if (saved) {
    return (
      <div role="status">
        <CheckCircle2 className="mb-4 h-12 w-12 text-primary" />
        <AuthTitle title="Password changed">You can log in with your new password now.</AuthTitle>
        <Button asChild className="mt-8 h-12 w-full text-base font-semibold"><Link href="/login">Log in</Link></Button>
      </div>
    );
  }

  return (
    <>
      <AuthTitle title="Choose a new password">
        {studentNumber ? <>For the account <span className="font-semibold text-foreground">{studentNumber}</span>.</> : 'You will use it the next time you log in.'}
      </AuthTitle>
      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        <AuthError>{error}</AuthError>
        {/* Password managers need to know which account the new password is for */}
        <input type="text" name="username" autoComplete="username" value={studentNumber} readOnly hidden />
        <div className="space-y-2">
          <Label htmlFor="new-password">New password</Label>
          <PasswordInput id="new-password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="new-password-hint" autoFocus required />
          <p id="new-password-hint" className="text-sm text-muted-foreground">At least 6 characters.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="repeat-password">New password again</Label>
          <PasswordInput id="repeat-password" autoComplete="new-password" value={repeated} onChange={(e) => setRepeated(e.target.value)} required />
        </div>
        <Button type="submit" className="h-12 w-full text-base font-semibold" disabled={saving}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {saving ? 'Saving...' : 'Save new password'}
        </Button>
      </form>
      {onNewCode && <p className="mt-4 text-sm text-muted-foreground">Took too long? <button type="button" onClick={onNewCode} className="py-2 font-medium text-primary hover:underline">Get a new code</button></p>}
    </>
  );
}
