'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { AuthError, AuthLayout, AuthTitle } from '@/components/auth/AuthLayout';
import { NewPasswordForm } from '@/components/auth/NewPasswordForm';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { checkCode, problemText, requestCode } from '@/lib/password-reset';

const CODE_LENGTH = 6;
const SEND_AGAIN_AFTER = 60;

export default function ForgotPasswordPage() {
  const [who, setWho] = useState('');
  /** Where the code went. Empty until it is sent. */
  const [sentTo, setSentTo] = useState<{ studentNumber: string; phone: string } | null>(null);
  const [code, setCode] = useState('');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  /** Runs one step: shows that it is busy, and what went wrong. */
  const run = async (step: () => Promise<void>) => {
    setError('');
    setNote('');
    setBusy(true);
    try {
      await step();
    } catch (problem) {
      setError(problemText(problem, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      setSentTo(await requestCode(who.trim()));
      setCode('');
      setWait(SEND_AGAIN_AFTER);
    });
  };
  const handleSendAgain = () => run(async () => {
    setSentTo(await requestCode(sentTo!.studentNumber));
    setCode('');
    setWait(SEND_AGAIN_AFTER);
    setNote('We sent a new code. The old one does not work any more.');
  });
  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => setToken(await checkCode(sentTo!.studentNumber, code)));
  };
  const startAgain = () => {
    setSentTo(null);
    setToken('');
    setCode('');
    setError('');
    setNote('');
  };

  return (
    <AuthLayout>
      {token ? (
        <NewPasswordForm token={token} studentNumber={sentTo?.studentNumber ?? ''} onNewCode={startAgain} />
      ) : !sentTo ? (
        <>
          <AuthTitle title="Forgot your password?">We send a code by SMS to the phone number on your account.</AuthTitle>
          <form onSubmit={handleSend} className="mt-8 space-y-5">
            <AuthError>{error}</AuthError>
            <div className="space-y-2">
              <Label htmlFor="who">Student number, phone or email</Label>
              <Input id="who" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="PA0107" className="h-12 md:text-base" value={who} onChange={(e) => setWho(e.target.value)} autoFocus required />
            </div>
            <Button type="submit" className="h-12 w-full text-base font-semibold" disabled={busy || !who.trim()}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {busy ? 'Sending...' : 'Send the code'}
            </Button>
          </form>
        </>
      ) : (
        <>
          <AuthTitle title="Enter the code">
            We sent {CODE_LENGTH} digits by SMS to <span className="whitespace-nowrap font-semibold text-foreground">{sentTo.phone || 'your phone'}</span>. The code works for 10 minutes.
          </AuthTitle>
          <form onSubmit={handleCheck} className="mt-8 space-y-5">
            <AuthError>{error}</AuthError>
            {note && <p role="status" className="rounded-md border border-primary/30 bg-primary/10 p-3 text-sm">{note}</p>}
            <div className="space-y-2">
              <Label htmlFor="code">Code from the SMS</Label>
              <Input id="code" inputMode="numeric" autoComplete="one-time-code" className="h-14 text-center text-2xl font-semibold tabular-nums tracking-[0.4em] md:text-2xl" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))} autoFocus required />
            </div>
            <Button type="submit" className="h-12 w-full text-base font-semibold" disabled={busy || code.length < CODE_LENGTH}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {busy ? 'One moment...' : 'Continue'}
            </Button>
          </form>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 text-sm">
            <button type="button" onClick={startAgain} disabled={busy} className="py-2 text-muted-foreground hover:text-foreground hover:underline">Use another account</button>
            <button type="button" onClick={handleSendAgain} disabled={busy || wait > 0} className="py-2 font-medium tabular-nums text-primary hover:underline disabled:text-muted-foreground disabled:no-underline">
              {wait > 0 ? `Send again in ${wait}s` : 'Send the code again'}
            </button>
          </div>
        </>
      )}
      <div className="mt-6 border-t pt-4 text-sm text-muted-foreground">
        <Link href="/login" className="inline-flex items-center py-2 hover:text-foreground hover:underline"><ArrowLeft className="mr-2 h-4 w-4" />Back to log in</Link>
      </div>
    </AuthLayout>
  );
}
