'use client';

import { Download } from 'lucide-react';
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { usePWAInstall } from './PWAProvider';

// Sidebar footer entry that installs the app (PWA). Shown only when the browser allows installing.
export function InstallAppMenuItem() {
  const { canInstall, install } = usePWAInstall();
  if (!canInstall) return null;
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        onClick={install}
        tooltip={{ children: 'Install App', side: 'right' }}
        className="text-primary"
      >
        <Download className="h-5 w-5" />
        <span>Install App</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
