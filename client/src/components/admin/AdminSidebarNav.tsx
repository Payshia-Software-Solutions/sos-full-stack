
"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { LayoutDashboard, LayoutGrid, LogOut, Home } from "lucide-react";
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  SidebarTrigger,
  SidebarGroupLabel
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { InstallAppMenuItem } from "@/components/providers/InstallAppMenuItem";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { useIsMobile } from "@/hooks/use-mobile";
import { appHref, findAdminLocation, findOpenApp, visibleApps } from "@/lib/admin-apps";
import Image from "next/image";

const generalItems = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/manage", label: "Apps", icon: LayoutGrid },
];

const studentViewItem = { href: "/dashboard", label: "Student View", icon: Home };

export function AdminSidebarNav() {
  const pathname = usePathname();
  const { user, logout, isImpersonating } = useAuth();
  const isMobile = useIsMobile();
  const { can } = useAdminAccess();

  const apps = visibleApps(can);
  const location = findAdminLocation(pathname);
  const appParam = useSearchParams().get("app");
  const currentApp = apps.find((app) => app.name === location?.app.name) ?? findOpenApp(apps, pathname, appParam);

  if (isMobile) {
    return null;
  }

  return (
    <Sidebar collapsible="icon" className="border-r">
      {/* Same height as AdminTopbar, so the two bottom borders form one line */}
      <SidebarHeader className="h-16 flex-row items-center justify-between border-b px-4 py-0 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
        <div className="flex items-center gap-2 group-data-[collapsible=icon]:hidden">
          <Image unoptimized src="https://content-provider.pharmacollege.lk/app-icon/android-chrome-192x192.png" alt="SOS App Logo" width={32} height={32} className="h-8 w-8" />
          <span className="font-headline text-lg font-semibold">Admin Panel</span>
        </div>
        <SidebarTrigger />
      </SidebarHeader>
      <SidebarContent className="p-2">
        <SidebarMenu>
          {generalItems.map((item) => (
            <SidebarMenuItem key={item.href}>
              <SidebarMenuButton asChild isActive={pathname === item.href && !currentApp} tooltip={{ children: item.label, side: "right" }}>
                <Link href={item.href}>
                  <item.icon className="h-5 w-5" />
                  <span className="group-data-[collapsible=icon]:hidden">{item.label}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>

        {/* Inside an app: that app's pages. The icon-only sidebar always lists the apps, since pages have no icons. */}
        {currentApp && (
          <div className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel className="gap-2">
              <currentApp.icon />
              {currentApp.name}
            </SidebarGroupLabel>
            <SidebarMenu>
              {currentApp.pages.map((page) => (
                <SidebarMenuItem key={page.href}>
                  <SidebarMenuButton asChild isActive={page.href === location?.page.href}>
                    <Link href={page.href}><span>{page.title}</span></Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </div>
        )}
        <div className={currentApp ? "mt-2 hidden border-t pt-2 group-data-[collapsible=icon]:block" : "mt-2 border-t pt-2"}>
          <SidebarMenu>
            {apps.map((app) => (
              <SidebarMenuItem key={app.name}>
                <SidebarMenuButton asChild isActive={app.name === currentApp?.name} tooltip={{ children: app.name, side: "right" }}>
                  <Link href={appHref(app)}>
                    <app.icon className="h-5 w-5" />
                    <span className="group-data-[collapsible=icon]:hidden">{app.name}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </div>

        <SidebarMenu className="mt-auto">
           {!isImpersonating && (
            <SidebarMenuItem>
                 <SidebarMenuButton
                    asChild
                    isActive={pathname.startsWith(studentViewItem.href)}
                    tooltip={{ children: studentViewItem.label, side: "right" }}
                    className="justify-start"
                >
                    <Link href={studentViewItem.href}>
                        <studentViewItem.icon className="h-5 w-5" />
                        <span className="group-data-[collapsible=icon]:hidden">{studentViewItem.label}</span>
                    </Link>
                </SidebarMenuButton>
            </SidebarMenuItem>
           )}
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter className="p-2 border-t">
        <SidebarMenu>
          <InstallAppMenuItem />
          <SidebarMenuItem>
            <SidebarMenuButton onClick={logout} tooltip={{ children: "Logout", side: "right" }}>
              <LogOut className="h-5 w-5" />
              <span className="group-data-[collapsible=icon]:hidden">Logout</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
           {user && (
            <SidebarMenuItem>
                <div className="flex items-center gap-3 p-2 group-data-[collapsible=icon]:justify-center">
                <Avatar className="h-8 w-8">
                    <AvatarImage src={user.avatar} alt={user.name} data-ai-hint="person avatar" />
                    <AvatarFallback>{user.name?.charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="group-data-[collapsible=icon]:hidden">
                    <p className="text-sm font-medium">{user.name}</p>
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                </div>
                </div>
            </SidebarMenuItem>
           )}
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
