"use client";

import { useContext, useEffect, useMemo, type ReactNode } from 'react';
import NProgress from 'nprogress';
import { usePathname } from 'next/navigation';
// Not a public API of Next: check this import when Next is upgraded
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';

/** The bar never stays longer than this, for example when a page sends the user back to where they were. */
const LONGEST_MS = 15_000;
let giveUp: ReturnType<typeof setTimeout> | undefined;

const finish = () => {
  clearTimeout(giveUp);
  NProgress.done();
};

/** Only for another page: a filter that changes the query string loads nothing here. */
const start = (href: string) => {
  const target = new URL(href, window.location.href);
  if (target.origin !== window.location.origin || target.pathname === window.location.pathname) return;
  clearTimeout(giveUp);
  giveUp = setTimeout(finish, LONGEST_MS);
  NProgress.start();
};

/**
 * Shows a bar at the top from the click until the next page is on the screen. The App Router has no
 * event for the start, so the children get a router that starts the bar. Both Link and useRouter use it.
 * The bar is styled in globals.css.
 */
export function TopLoader({ children }: { children: ReactNode }) {
  const router = useContext(AppRouterContext);
  const pathname = usePathname();

  const routerWithBar = useMemo<typeof router>(() => router && {
    ...router,
    push: (href, options) => { start(href); router.push(href, options); },
    replace: (href, options) => { start(href); router.replace(href, options); },
  }, [router]);

  useEffect(() => {
    NProgress.configure({ showSpinner: false });
  }, []);

  // The new page is on the screen
  useEffect(finish, [pathname]);

  return <AppRouterContext.Provider value={routerWithBar}>{children}</AppRouterContext.Provider>;
}
