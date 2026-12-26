import type { ReactNode } from 'react';
import Image from 'next/image';
import { AlertCircle } from 'lucide-react';
import { PharmacyCounter, PharmacyWall } from '@/components/auth/PharmacyCounter';

const LOGO = 'https://content-provider.pharmacollege.lk/app-icon/android-chrome-192x192.png';

/** The page around the login and password forms: the college on the left, the form on the right. On a phone the college is a strip at the top. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background lg:flex-row">
      <aside className="relative flex h-52 shrink-0 flex-col overflow-hidden bg-[#0d443e] text-white lg:h-auto lg:w-[54%]">
        <div className="relative z-10 flex items-center gap-3 p-5 sm:px-8 lg:p-10">
          <Image unoptimized src={LOGO} alt="" width={44} height={44} className="h-10 w-10 rounded-lg lg:h-11 lg:w-11" />
          <div className="leading-tight">
            <p className="font-headline text-lg font-semibold">SOS App</p>
            <p className="text-sm text-white/75">Ceylon Pharma College</p>
          </div>
        </div>
        <div className="relative z-10 hidden max-w-xl px-10 pt-4 lg:block xl:max-w-[54%] xl:pt-8">
          <p className="font-headline text-balance text-4xl font-semibold leading-tight xl:text-5xl xl:leading-[1.1] 2xl:text-6xl 2xl:leading-[1.08]">Your student support hub</p>
          <p className="mt-4 max-w-md text-balance text-base text-white/80">Courses, payments, support tickets and practice games, all in one place.</p>
        </div>
        <PharmacyWall className="absolute right-0 top-0 hidden w-[46%] xl:block" />
        <PharmacyCounter className="absolute inset-x-0 bottom-0 h-36 w-full overflow-visible lg:h-[min(56%,calc(100%-330px))]" />
      </aside>

      <main className="flex flex-1 items-start justify-center px-5 py-8 sm:px-8 lg:items-center lg:py-12">
        <div className="auth-steps w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}

export function AuthTitle({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h1 className="font-headline text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-muted-foreground">{children}</p>
    </>
  );
}

export function AuthError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <div role="alert" className="flex gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-red-700 dark:text-red-300">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}
