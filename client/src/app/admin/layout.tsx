

"use client";

import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AdminSidebarNav } from "@/components/admin/AdminSidebarNav";
import { MobileHeader } from "@/components/dashboard/MobileHeader"; // Can be reused or a new AdminMobileHeader
import { MobileDetailActiveProvider, useMobileDetailActive } from '@/contexts/MobileDetailActiveContext';
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { ProtectedRoute } from "@/contexts/AuthContext";
import { useAuth } from "@/contexts/AuthContext";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { AdminBottomDock } from "@/components/admin/AdminBottomDock";
import { AdminTopbar } from "@/components/admin/AdminTopbar";
import { AdminPageGate } from "@/components/admin/AdminPageGate";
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

  useEffect(() => {
    if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
    }
  }, [pathname]);

  useEffect(() => {
    if (!isLoading && user?.role !== 'staff') {
      // If the user is impersonating, they can be a 'student'. We don't want to redirect them.
      if (!isImpersonating) {
         router.replace('/dashboard'); // Redirect non-staff users away
      }
    }
  }, [user, isLoading, router, isImpersonating]);

  if (isLoading) {
    return (
        <div className="flex h-screen w-screen items-center justify-center">
            <p>Loading Admin Dashboard...</p>
        </div>
    );
  }

  // A non-staff user who is not impersonating should not see the admin layout.
  if (user?.role !== 'staff' && !isImpersonating) {
     return (
        <div className="flex h-screen w-screen items-center justify-center">
            <p>Access Denied. Redirecting...</p>
        </div>
    );
  }


  return (
    <div className="flex flex-col h-screen" style={{'--header-height': '3.5rem'} as React.CSSProperties}>
      <MobileHeader /> 
      <div className="flex flex-1 overflow-hidden w-screen">
        <AdminSidebarNav />
        <main 
          className={cn(
            "flex-1 flex flex-col bg-background animate-in fade-in-50 slide-in-from-bottom-4 duration-500 min-w-0"
          )}
        >
          <AdminTopbar />
          <div ref={scrollContainerRef} className="flex-1 flex flex-col overflow-y-auto">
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
