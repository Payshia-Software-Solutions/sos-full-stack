'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Preloader } from '@/components/ui/preloader';
import { useAuth } from '@/contexts/AuthContext';

export default function HomePage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading) {
      if (isAuthenticated && user) {
        if (user.role === 'staff') {
          router.replace('/admin/dashboard');
        } else {
          router.replace('/dashboard');
        }
      } else {
        router.replace('/login');
      }
    }
  }, [user, isAuthenticated, isLoading, router]);

  return <Preloader />;
}
