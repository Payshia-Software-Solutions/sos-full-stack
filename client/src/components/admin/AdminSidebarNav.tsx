"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import * as Accordion from "@radix-ui/react-accordion";
import { ChevronRight, ChevronsUpDown, Download, Home, Gauge, LayoutGrid, LogOut } from "lucide-react";
import { usePWAInstall } from "@/components/providers/PWAProvider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { useIsMobile } from "@/hooks/use-mobile";
import { appHref, findAdminLocation, findOpenApp, visibleApps, type AdminApp } from "@/lib/admin-apps";

const generalItems = [
  { href: "/admin/dashboard", label: "Dashboard", icon: Gauge },
  { href: "/admin/manage", label: "Apps", icon: LayoutGrid },
];

/** An app that opens in place and lists its pages. */
function AppGroup({ app, isCurrent, isOpen, pageHref }: { app: AdminApp; isCurrent: boolean; isOpen: boolean; pageHref?: string }) {
  return (
    <Accordion.Item value={app.name} asChild>
      <SidebarMenuItem>
        <Accordion.Header asChild>
          <div>
            <Accordion.Trigger asChild>
              {/* While its pages show, the highlight is on the page */}
              <SidebarMenuButton isActive={isCurrent && !isOpen} className={isCurrent ? "font-medium" : undefined}>
                <app.icon />
                <span className="flex-1">{app.name}</span>
                <ChevronRight className="text-muted-foreground transition-transform duration-200 [[data-state=open]>&]:rotate-90" aria-hidden />
              </SidebarMenuButton>
            </Accordion.Trigger>
          </div>
        </Accordion.Header>
        <Accordion.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down motion-reduce:animate-none">
          <ul className="ml-4 space-y-0.5 border-l border-sidebar-border py-1 pl-2 pr-0.5">
            {app.pages.map((page) => {
              const active = page.href === pageHref;
              return (
                <li key={page.href}>
                  <SidebarMenuButton asChild isActive={active} className="h-auto py-1.5 [&>span:last-child]:whitespace-normal">
                    <Link href={page.href} aria-current={active ? "page" : undefined}><span>{page.title}</span></Link>
                  </SidebarMenuButton>
                </li>
              );
            })}
          </ul>
        </Accordion.Content>
      </SidebarMenuItem>
    </Accordion.Item>
  );
}

function AppLink({ app, isActive }: { app: AdminApp; isActive: boolean }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={isActive} tooltip={{ children: app.name, side: "right" }}>
        <Link href={appHref(app)}><app.icon /><span>{app.name}</span></Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function UserMenu() {
  const { user, logout, isImpersonating } = useAuth();
  const { canInstall, install } = usePWAInstall();
  if (!user) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton size="lg" aria-label={`Account menu of ${user.name}`} className="data-[state=open]:bg-sidebar-accent">
          <Avatar className="h-8 w-8">
            <AvatarImage src={user.avatar} alt="" />
            <AvatarFallback>{user.name?.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1 leading-tight group-data-[collapsible=icon]:hidden">
            <span className="block truncate font-medium">{user.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
          </span>
          <ChevronsUpDown className="text-muted-foreground group-data-[collapsible=icon]:hidden" aria-hidden />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="break-words font-medium">{user.name}</p>
          <p className="break-all text-xs text-muted-foreground">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {!isImpersonating && (
          <DropdownMenuItem asChild><Link href="/dashboard"><Home className="mr-2 h-4 w-4" />Student View</Link></DropdownMenuItem>
        )}
        {canInstall && <DropdownMenuItem onSelect={() => install()}><Download className="mr-2 h-4 w-4" />Install App</DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => logout()}><LogOut className="mr-2 h-4 w-4" />Logout</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AdminSidebarNav() {
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const { can } = useAdminAccess();
  const { state } = useSidebar();
  const listRef = useRef<HTMLUListElement>(null);

  const apps = visibleApps(can);
  const location = findAdminLocation(pathname);
  const appParam = useSearchParams().get("app");
  const currentName = (apps.find((app) => app.name === location?.app.name) ?? findOpenApp(apps, pathname, appParam))?.name;
  const pageHref = location?.page.href;

  // The app of the current page opens by itself; after that the user opens and closes any app
  const [openName, setOpenName] = useState(currentName ?? "");
  useEffect(() => {
    if (currentName) setOpenName(currentName);
  }, [currentName, pageHref]);

  // In a long list the current page can be out of view. Wait for the list to finish opening.
  useEffect(() => {
    const timer = setTimeout(() => listRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" }), 250);
    return () => clearTimeout(timer);
  }, [pageHref, state]);

  if (isMobile) {
    return null;
  }

  return (
    <Sidebar collapsible="icon" className="border-r">
      {/* Same height as AdminTopbar, so the two bottom borders form one line */}
      <SidebarHeader className="h-16 flex-row items-center justify-between border-b px-4 py-0 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
        <Link href="/admin/dashboard" className="flex items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:hidden">
          <Image unoptimized src="https://content-provider.pharmacollege.lk/app-icon/android-chrome-192x192.png" alt="" width={32} height={32} className="h-8 w-8" />
          <span className="font-headline text-lg font-semibold">Admin Panel</span>
        </Link>
        <SidebarTrigger />
      </SidebarHeader>

      {/* The space for the scrollbar is always kept, so rows do not change width when a list opens */}
      <SidebarContent className="gap-0 py-2 pl-2 [scrollbar-gutter:stable] group-data-[collapsible=icon]:pr-2 group-data-[collapsible=icon]:[scrollbar-gutter:auto]">
        <SidebarMenu>
          {generalItems.map((item) => (
            <SidebarMenuItem key={item.href}>
              <SidebarMenuButton asChild isActive={pathname === item.href && !currentName} tooltip={{ children: item.label, side: "right" }}>
                <Link href={item.href}><item.icon /><span>{item.label}</span></Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
        <div className="my-2 shrink-0 border-t border-sidebar-border" />
        {state === "collapsed" ? (
          <SidebarMenu>{apps.map((app) => <AppLink key={app.name} app={app} isActive={app.name === currentName} />)}</SidebarMenu>
        ) : (
          <Accordion.Root type="single" collapsible value={openName} onValueChange={setOpenName} asChild>
            <SidebarMenu ref={listRef}>
              {apps.map((app) => app.pages.length === 1
                ? <AppLink key={app.name} app={app} isActive={app.name === currentName} />
                : <AppGroup key={app.name} app={app} isCurrent={app.name === currentName} isOpen={app.name === openName} pageHref={pageHref} />)}
            </SidebarMenu>
          </Accordion.Root>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t p-2">
        <SidebarMenu>
          <SidebarMenuItem><UserMenu /></SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
