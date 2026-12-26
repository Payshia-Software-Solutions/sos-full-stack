'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CreditCard, Loader2 } from 'lucide-react';
import { AuthError, AuthLayout, AuthTitle } from '@/components/auth/AuthLayout';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { problemText } from '@/lib/password-reset';

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoggingIn(true);
    try {
      await login(username.trim(), password);
      // On success, the auth context handles redirection.
    } catch (problem) {
      setError(problemText(problem, 'The login did not work. Try again.'));
      setIsLoggingIn(false);
    }
  };

  return (
    <AuthLayout>
      <AuthTitle title="Log in">Use your student number or staff account.</AuthTitle>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        <AuthError>{error}</AuthError>
        <div className="space-y-2">
          <Label htmlFor="username">Username or email</Label>
          <Input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="PA0107"
            className="h-12 md:text-base"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link href="/forgot-password" className="-my-2 py-2 text-sm font-medium text-primary hover:underline">Forgot password?</Link>
          </div>
          <PasswordInput id="password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        <Button type="submit" className="h-12 w-full text-base font-semibold" disabled={isLoggingIn}>
          {isLoggingIn && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {isLoggingIn ? 'Logging in...' : 'Log in'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New here?{' '}
        <Link href="/register" className="font-semibold text-primary hover:underline">Create an account</Link>
      </p>
      <div className="mt-6 border-t pt-6">
        <Button asChild variant="outline" className="h-12 w-full">
          <Link href="/payment"><CreditCard className="mr-2 h-4 w-4" />Make a payment</Link>
        </Button>
      </div>
    </AuthLayout>
  );
}
