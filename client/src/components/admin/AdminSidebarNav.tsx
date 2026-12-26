
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare, Ticket, LayoutDashboard, LogOut, Search, Wrench, Megaphone, Video, Home, MoreHorizontal, Award, ClipboardCheck, ChevronRight, Cake, CreditCard, ShieldCheck, CalendarDays } from "lucide-react";
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  SidebarTrigger,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton
} from "@/components/ui/sidebar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { ThemeSwitcher } from "../ui/ThemeSwitcher";
import { InstallAppMenuItem } from "@/components/providers/InstallAppMenuItem";
import { useIsMobile } from "@/hooks/use-mobile";
import Image from "next/image";

type NavItem = {
  href?: string;
  label: string;
  icon: any;
  subItems?: { href: string; label: string }[];
};

const navItems: NavItem[] = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/tickets", label: "Tickets", icon: Ticket },
  { href: "/admin/chat", label: "Chats", icon: MessageSquare },
  { href: "/admin/blogs", label: "Blogs", icon: Megaphone },
  { href: "/admin/events", label: "Events", icon: CalendarDays },
  { href: "/admin/manage/convocation-generate", label: "Issue Certificates", icon: Award },
  { href: "/admin/manage/document-verification", label: "Verify KYC", icon: ShieldCheck },
  { 
    label: "WinPharma", 
    icon: ClipboardCheck,
    subItems: [
        { href: "/admin/manage/winpharma-submissions", label: "Submissions" },
        { href: "/admin/manage/winpharma-common-reasons", label: "Common Reasons" }
    ]
  },
  { href: "/admin/manage/payment-history", label: "Payment History", icon: CreditCard },
  { href: "/admin/manage", label: "Manage", icon: Wrench },
  { href: "/admin/birthday-wishes", label: "Birthday Wishes", icon: Cake },
  { href: "/admin/more", label: "More", icon: MoreHorizontal },
];

const studentViewItem = { href: "/dashboard", label: "Student View", icon: Home };

export function AdminSidebarNav() {
  const pathname = usePathname();
  const { user, logout, isImpersonating } = useAuth();
  const isMobile = useIsMobile();

  if (isMobile) {
    return null;
  }

  return (
    <Sidebar collapsible="icon" className="border-r">
      <SidebarHeader className="p-4 flex items-center gap-2 justify-between">
        <div className="flex items-center gap-2">
           <Image unoptimized src="https://content-provider.pharmacollege.lk/app-icon/android-chrome-192x192.png" alt="SOS App Logo" width={32} height={32} className="w-8 h-8 hidden md:block" />
           <h1 className="text-xl font-headline font-semibold group-data-[collapsible=icon]:hidden hidden md:block">Admin Panel</h1>
        </div>
         <Button variant="ghost" size="icon" className="hidden md:flex" asChild>
           <SidebarTrigger />
         </Button>
      </SidebarHeader>
      <SidebarContent className="p-2">
        <SidebarMenu>
          {navItems.map((item) => (
            item.subItems ? (
              <Collapsible
                key={item.label}
                asChild
                defaultOpen={item.subItems.some((subItem) => pathname.startsWith(subItem.href))}
                className="group/collapsible"
              >
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton tooltip={{ children: item.label, side: "right" }}>
                      <item.icon className="h-5 w-5" />
                      <span className="group-data-[collapsible=icon]:hidden">{item.label}</span>
                      <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90 group-data-[collapsible=icon]:hidden h-4 w-4" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {item.subItems.map((subItem) => (
                        <SidebarMenuSubItem key={subItem.label}>
                          <SidebarMenuSubButton asChild isActive={pathname.startsWith(subItem.href)}>
                            <Link href={subItem.href}>
                              <span>{subItem.label}</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
            ) : (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  asChild
                  isActive={item.href === '/admin/dashboard' ? pathname === item.href : pathname?.startsWith(item.href || '')}
                  tooltip={{ children: item.label, side: "right" }}
                  className="justify-start"
                >
                  <Link href={item.href || '#'}>
                    <item.icon className="h-5 w-5" />
                    <span className="group-data-[collapsible=icon]:hidden">{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          ))}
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
            <div className="flex items-center justify-between group-data-[collapsible=icon]:justify-center">
              <div className="group-data-[collapsible=icon]:hidden">
                <ThemeSwitcher />
              </div>
              <SidebarMenuItem>
                <SidebarMenuButton
                    onClick={logout}
                    tooltip={{children: "Logout", side: "right"}}
                    className="justify-center"
                >
                    <LogOut className="h-5 w-5" />
                    <span className="sr-only group-data-[collapsible=icon]:not-sr-only group-data-[collapsible=expanded]:sr-only">Logout</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </div>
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
