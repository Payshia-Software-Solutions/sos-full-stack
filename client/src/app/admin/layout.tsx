

"use client";

import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AdminSidebarNav } from "@/components/admin/AdminSidebarNav";
import { MobileHeader } from "@/components/dashboard/MobileHeader"; // Can be reused or a new AdminMobileHeader
import { MobileDetailActiveProvider, useMobileDetailActive } from '@/contexts/MobileDetailActiveContext';
import { useHideOnScroll } from "@/hooks/use-hide-on-scroll";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePageReveal } from "@/hooks/use-page-reveal";
import { cn } from "@/lib/utils";
import { ProtectedRoute } from "@/contexts/AuthContext";
import { useAuth } from "@/contexts/AuthContext";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { AdminBottomDock } from "@/components/admin/AdminBottomDock";
import { AdminTopbar } from "@/components/admin/AdminTopbar";
import { StaffLock } from "@/components/admin/StaffLock";
import { AdminPageGate } from "@/components/admin/AdminPageGate";
import { SnowOverlay } from "@/components/snow/SnowOverlay";
import { Preloader } from "@/components/ui/preloader";
import { ImpersonationBanner } from "@/components/admin/ImpersonationBanner";
import { useAdminTheme } from "@/lib/admin-theme";


// We need a sub-component to access the context values for conditional styling
function LayoutContent({ children }: { children: React.ReactNode }) {
  const { isMobileDetailActive } = useMobileDetailActive();
  const isMobile = useIsMobile();
  const { user, isLoading, isImpersonating, stopImpersonating } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const { hidden: headerHidden, onScroll, show: showHeader } = useHideOnScroll(56);

  useEffect(() => {
    if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
    }
    showHeader();
  }, [pathname, showHeader]);

  usePageReveal(scrollContainerRef, pathname);

  useEffect(() => {
    if (!isLoading && user?.role !== 'staff') {
      // If the user is impersonating, they can be a 'student'. We don't want to redirect them.
      if (!isImpersonating) {
         router.replace('/dashboard'); // Redirect non-staff users away
      }
    }
  }, [user, isLoading, router, isImpersonating]);

  if (isLoading) {
    return <Preloader message="Loading your dashboard..." />;
  }

  // A non-staff user who is not impersonating should not see the admin layout.
  if (user?.role !== 'staff' && !isImpersonating) {
    return <Preloader message="This page is for staff only. Taking you back..." />;
  }


  return (
    // Never wider or taller than the screen: a phone makes the whole page bigger to fit what sticks out, and it then scrolls both ways
    <div className="relative flex h-dvh w-full min-w-0 flex-col overflow-hidden" style={{'--header-height': '3.5rem'} as React.CSSProperties}>
      {/* On a phone it slides away while you scroll down. h-14 and -mt-14 are the 56 pixels above. */}
      <div className={cn(
        "transition-[margin,visibility] duration-200 ease-out motion-reduce:transition-none md:mt-0",
        headerHidden && isMobile && !isMobileDetailActive && "invisible -mt-14"
      )}>
        <MobileHeader />
      </div>
      <div className="flex min-h-0 w-full flex-1 overflow-hidden">
        <AdminSidebarNav />
        <main 
          className={cn(
            "flex-1 flex flex-col bg-background min-w-0"
          )}
        >
          <AdminTopbar />
          <div ref={scrollContainerRef} onScroll={onScroll} className="flex-1 flex flex-col overflow-y-auto">
            <SidebarInset 
                className={cn(
                  "flex-1 flex flex-col min-w-0 min-h-full",
                  isMobile ? (isMobileDetailActive ? "pb-6" : "pb-28") : "pb-12 sm:pb-16"
                )}
            >
              <AdminPageGate>{children}</AdminPageGate>
            </SidebarInset>
          </div>
        </main>
      </div>
      <AdminBottomDock />
      <SnowOverlay />
      <StaffLock />
    </div>
  );
}

/** SidebarProvider saves the last state of the sidebar in this cookie. */
const sidebarWasClosed = () => typeof document !== "undefined" && document.cookie.includes("sidebar_state=false");

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { darkTheme } = useAdminTheme();

  // On <html>, not a wrapper: dialogs and menus render outside this layout
  useEffect(() => {
    document.documentElement.classList.add("admin-theme");
    return () => document.documentElement.classList.remove("admin-theme");
  }, []);

  useEffect(() => {
    document.documentElement.dataset.darkTheme = darkTheme;
    return () => {
      delete document.documentElement.dataset.darkTheme;
    };
  }, [darkTheme]);

  return (
    <ProtectedRoute>
      <MobileDetailActiveProvider>
        <SidebarProvider defaultOpen={!sidebarWasClosed()}>
          <LayoutContent>{children}</LayoutContent>
        </SidebarProvider>
      </MobileDetailActiveProvider>
    </ProtectedRoute>
  );
}
