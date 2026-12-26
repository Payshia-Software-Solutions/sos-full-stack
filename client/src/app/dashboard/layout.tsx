
"use client";

import { usePathname } from "next/navigation";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { SidebarNav } from "@/components/dashboard/SidebarNav";
import { MobileHeader } from "@/components/dashboard/MobileHeader";
import { BottomDock } from "@/components/dashboard/BottomDock";
import { MobileDetailActiveProvider, useMobileDetailActive } from '@/contexts/MobileDetailActiveContext';
import { useIsMobile } from "@/hooks/use-mobile";
import { usePageReveal } from "@/hooks/use-page-reveal";
import { cn } from "@/lib/utils";
import { ProtectedRoute, useAuth } from "@/contexts/AuthContext";
import { KYCVerificationGuard } from "@/components/dashboard/KYCVerificationGuard";
import { ImpersonationBanner } from "@/components/admin/ImpersonationBanner";
import { SnowOverlay } from "@/components/snow/SnowOverlay";
import { useEffect, useRef } from "react";


// We need a sub-component to access the context values for conditional styling
function LayoutContent({ children }: { children: React.ReactNode }) {
  const { isMobileDetailActive } = useMobileDetailActive();
  const isMobile = useIsMobile();
  const pathname = usePathname();
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
    }
  }, [pathname]);

  usePageReveal(scrollContainerRef, pathname);

  // Hide footer on specific pages
  const hideFooter = pathname === '/dashboard/chat' || pathname.startsWith('/dashboard/tickets');

  return (
    <div className="flex flex-col h-screen">
      <MobileHeader />
      <div className="flex flex-1 overflow-hidden w-screen">
        <SidebarNav />
        <div className="flex flex-1 flex-col overflow-hidden">
          <main 
            ref={scrollContainerRef}
            className={cn(
              "flex flex-col flex-1 overflow-y-auto bg-background",
              // Apply pb-14 for bottom dock space only if mobile and not in detail view
              isMobile ? (isMobileDetailActive ? "" : "pb-32") : "",
            )}
          >
            <SidebarInset className="flex-1">
              <KYCVerificationGuard>
                {children}
              </KYCVerificationGuard>
            </SidebarInset>
          </main>
        </div>
      </div>
      <BottomDock />
      <SnowOverlay />
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedRoute>
      <MobileDetailActiveProvider>
          <SidebarProvider defaultOpen>
            <LayoutContent>{children}</LayoutContent>
          </SidebarProvider>
      </MobileDetailActiveProvider>
    </ProtectedRoute>
  );
}
