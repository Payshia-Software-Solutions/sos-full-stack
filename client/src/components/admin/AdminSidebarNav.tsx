"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import * as Accordion from "@radix-ui/react-accordion";
import { ChevronRight, ChevronsUpDown, Download, Home, Gauge, LayoutGrid, LogOut, Pin, PinOff, Sparkles, type LucideIcon } from "lucide-react";
import { usePWAInstall } from "@/components/providers/PWAProvider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { useIsMobile } from "@/hooks/use-mobile";
import { appHref, findAdminLocation, findOpenApp, listedApps, visibleApps, type AdminApp } from "@/lib/admin-apps";
import { readPageVisits } from "@/lib/admin-page-visits";
import type { AdminPage } from "@/lib/admin-pages";
import { readPinnedPages, togglePinnedPage } from "@/lib/admin-pinned-pages";
import { cn } from "@/lib/utils";

const generalItems = [
  { href: "/admin/dashboard", label: "Dashboard", icon: Gauge },
  { href: "/admin/ai-assistant", label: "AI Assistant", icon: Sparkles },
  { href: "/admin/manage", label: "Apps", icon: LayoutGrid },
];
const FREQUENT_COUNT = 4;

/** Grey icons keep the names easy to scan; the current row gets a bar and a coloured icon. */
const ROW = "relative h-9 gap-3 px-3 [&>svg]:text-muted-foreground hover:[&>svg]:text-current data-[active=true]:font-medium [&[data-active=true]>svg]:text-primary data-[active=true]:before:absolute data-[active=true]:before:inset-y-2 data-[active=true]:before:left-0 data-[active=true]:before:w-[3px] data-[active=true]:before:rounded-full data-[active=true]:before:bg-primary group-data-[collapsible=icon]:before:hidden";

function SectionLabel({ children }: { children: string }) {
  return <h2 className="px-3 pb-1.5 pt-5 text-xs font-medium text-muted-foreground group-data-[collapsible=icon]:hidden">{children}</h2>;
}

function NavLink({ href, label, icon: Icon, isActive }: { href: string; label: string; icon: LucideIcon; isActive: boolean }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={isActive} className={ROW} tooltip={{ children: label, side: "right" }}>
        <Link href={href} aria-current={isActive ? "page" : undefined}><Icon /><span>{label}</span></Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/** Goes in a "group/pin" row. Shows on hover or keyboard focus, and always on touch screens. */
function PinButton({ page, isPinned, onToggle }: { page: AdminPage; isPinned: boolean; onToggle: (href: string) => void }) {
  const Icon = isPinned ? PinOff : Pin;
  return (
    <button
      type="button"
      onClick={() => onToggle(page.href)}
      title={isPinned ? "Unpin" : "Pin to sidebar"}
      aria-label={isPinned ? `Unpin ${page.title}` : `Pin ${page.title} to sidebar`}
      className="absolute right-1 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground opacity-0 outline-none ring-sidebar-ring hover:text-foreground focus-visible:ring-2 group-focus-within/pin:opacity-100 group-hover/pin:opacity-100 [@media(hover:none)]:opacity-100"
    >
      <Icon className="h-3.5 w-3.5" />
    </button>
  );
}

/** A page listed outside its app, with the icon of the app. The highlight stays in the menu, so that only one row has it. */
function ShortcutLink({ app, page, isPinned, onTogglePin }: { app: AdminApp; page: AdminPage; isPinned: boolean; onTogglePin: (href: string) => void }) {
  return (
    <SidebarMenuItem className="group/pin">
      <SidebarMenuButton asChild className={cn(ROW, "pr-8")}>
        <Link href={page.href}><app.icon /><span>{page.title}</span></Link>
      </SidebarMenuButton>
      <PinButton page={page} isPinned={isPinned} onToggle={onTogglePin} />
    </SidebarMenuItem>
  );
}

/** An app that opens in place and lists its pages. */
function AppGroup({ app, isCurrent, isOpen, pageHref, pinned, onTogglePin }: {
  app: AdminApp; isCurrent: boolean; isOpen: boolean; pageHref?: string; pinned: string[]; onTogglePin: (href: string) => void;
}) {
  return (
    <Accordion.Item value={app.name} asChild>
      <SidebarMenuItem>
        <Accordion.Header asChild>
          <div>
            <Accordion.Trigger asChild>
              {/* While its pages show, the highlight is on the page */}
              <SidebarMenuButton isActive={isCurrent && !isOpen} className={cn(ROW, isCurrent && "font-medium [&>svg:first-child]:text-primary")}>
                <app.icon />
                <span className="flex-1">{app.name}</span>
                <ChevronRight className="text-muted-foreground transition-transform duration-200 [[data-state=open]>&]:rotate-90" aria-hidden />
              </SidebarMenuButton>
            </Accordion.Trigger>
          </div>
        </Accordion.Header>
        <Accordion.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down motion-reduce:animate-none">
          <ul className="ml-5 space-y-0.5 border-l border-sidebar-border py-1 pl-2.5 pr-0.5">
            {app.pages.map((page) => {
              const active = page.href === pageHref;
              return (
                <li key={page.href} className="group/pin relative">
                  <SidebarMenuButton asChild isActive={active} className="h-auto py-1.5 pr-8 text-muted-foreground hover:text-sidebar-accent-foreground data-[active=true]:font-medium [&>span:last-child]:whitespace-normal">
                    <Link href={page.href} aria-current={active ? "page" : undefined}><span>{page.title}</span></Link>
                  </SidebarMenuButton>
                  <PinButton page={page} isPinned={pinned.includes(page.href)} onToggle={onTogglePin} />
                </li>
              );
            })}
          </ul>
        </Accordion.Content>
      </SidebarMenuItem>
    </Accordion.Item>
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

  const apps = listedApps(visibleApps(can));
  const location = findAdminLocation(pathname);
  const appParam = useSearchParams().get("app");
  const openApp = findOpenApp(apps, pathname, appParam);
  const currentName = (apps.find((app) => app.name === location?.app.name) ?? openApp)?.name;
  const pageHref = location?.page.href;

  // The app of the current page opens by itself; after that the user opens and closes any app
  const [openName, setOpenName] = useState(currentName ?? "");
  useEffect(() => {
    if (currentName) setOpenName(currentName);
  }, [currentName, pageHref]);

  // Read once, so that the links do not change places while you work
  const [visits, setVisits] = useState<Record<string, number>>({});
  useEffect(() => setVisits(readPageVisits()), []);
  const [pinned, setPinned] = useState<string[]>([]);
  useEffect(() => setPinned(readPinnedPages()), []);
  const togglePin = (href: string) => setPinned(togglePinnedPage(href));

  const entries = apps.flatMap((app) => app.pages.map((page) => ({ app, page })));
  const pinnedEntries = entries
    .filter(({ page }) => pinned.includes(page.href))
    .sort((a, b) => pinned.indexOf(a.page.href) - pinned.indexOf(b.page.href));
  const frequent = entries
    .filter(({ page }) => visits[page.href] > 0 && !pinned.includes(page.href))
    .sort((a, b) => visits[b.page.href] - visits[a.page.href])
    .slice(0, FREQUENT_COUNT);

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
          {generalItems.filter((item) => can(item.href)).map((item) => <NavLink key={item.href} {...item} isActive={pathname === item.href && !openApp} />)}
        </SidebarMenu>
        {state !== "collapsed" && pinnedEntries.length > 0 && (
          <>
            <SectionLabel>Pinned</SectionLabel>
            <SidebarMenu>
              {pinnedEntries.map((entry) => <ShortcutLink key={entry.page.href} {...entry} isPinned onTogglePin={togglePin} />)}
            </SidebarMenu>
          </>
        )}
        <div className="my-2 hidden shrink-0 border-t border-sidebar-border group-data-[collapsible=icon]:block" />
        {apps.length > 0 && <SectionLabel>Menu</SectionLabel>}
        {state === "collapsed" ? (
          <SidebarMenu>{apps.map((app) => <NavLink key={app.name} href={appHref(app)} label={app.name} icon={app.icon} isActive={app.name === currentName} />)}</SidebarMenu>
        ) : (
          <Accordion.Root type="single" collapsible value={openName} onValueChange={setOpenName} asChild>
            <SidebarMenu ref={listRef}>
              {apps.map((app) => app.pages.length === 1
                ? <NavLink key={app.name} href={appHref(app)} label={app.name} icon={app.icon} isActive={app.name === currentName} />
                : <AppGroup key={app.name} app={app} isCurrent={app.name === currentName} isOpen={app.name === openName} pageHref={pageHref} pinned={pinned} onTogglePin={togglePin} />)}
            </SidebarMenu>
          </Accordion.Root>
        )}
        {state !== "collapsed" && frequent.length > 0 && (
          <>
            <SectionLabel>Frequently used</SectionLabel>
            <SidebarMenu>
              {frequent.map((entry) => <ShortcutLink key={entry.page.href} {...entry} isPinned={false} onTogglePin={togglePin} />)}
            </SidebarMenu>
          </>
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
