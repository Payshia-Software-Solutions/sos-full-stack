'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useToast } from "@/hooks/use-toast";
import { deleteSavedCopies } from "@/lib/private-data";

// This interface is needed because BeforeInstallPromptEvent is not in the default TS libs.
interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

// Install state for the sidebar "Install App" button (no floating card over the page).
interface PWAInstallContextValue {
  canInstall: boolean;
  install: () => void;
}
const PWAInstallContext = createContext<PWAInstallContextValue>({ canInstall: false, install: () => {} });
export const usePWAInstall = () => useContext(PWAInstallContext);

export function PWAProvider({ children }: { children: ReactNode }) {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    void deleteSavedCopies();
    if ('serviceWorker' in navigator) {
      const register = () => {
        navigator.serviceWorker.register('/sw.js').then(
          (registration) => {
            console.log('Service Worker registered with scope:', registration.scope);
          },
          (error) => {
            console.error('Service Worker registration failed:', error);
          }
        );
      };
      // Often the page has loaded before this runs, and the event does not come any more
      if (document.readyState === 'complete') register();
      else window.addEventListener('load', register, { once: true });
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      // Do not show the install prompt if the app is already installed
      if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone) {
          return false;
      }
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    const handleAppInstalled = () => {
        setInstallPrompt(null);
        toast({ title: 'Success', description: 'App installed successfully!' });
    };

    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [toast]);

  const handleInstallClick = () => {
    if (!installPrompt) {
      return;
    }
    installPrompt.prompt();
    installPrompt.userChoice.then((choiceResult) => {
      if (choiceResult.outcome === 'accepted') {
        console.log('User accepted the install prompt');
      } else {
        console.log('User dismissed the install prompt');
      }
      setInstallPrompt(null);
    });
  };
  
  return (
    <PWAInstallContext.Provider value={{ canInstall: !!installPrompt, install: handleInstallClick }}>
      {children}
    </PWAInstallContext.Provider>
  );
}
