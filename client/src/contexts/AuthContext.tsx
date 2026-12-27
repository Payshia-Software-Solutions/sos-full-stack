'use client';

import { LMS_API_URL } from "@/lib/config";
import type { UserProfile } from '@/lib/types';
import type { ReactNode } from 'react';
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Preloader } from '@/components/ui/preloader';
import { ImpersonationBanner } from '@/components/admin/ImpersonationBanner';
import { getStudentEnrollments } from '@/lib/actions/users';
import { getStudentKycStatus } from '@/lib/actions/kyc';
import { ADMIN_TOKEN_KEY } from '@/lib/actions/ai';
import { sendStaffLoginWithChanges } from '@/lib/staff-fetch';
import { deletePrivateData } from '@/lib/private-data';
import { useQueryClient } from '@tanstack/react-query';

sendStaffLoginWithChanges();

interface AuthContextType {
  user: UserProfile | null;
  login: (usernameOrEmail: string, password?: string) => Promise<void>;
  logout: () => void;
  isLoading: boolean;
  isAuthenticated: boolean;
  loginAsStudent: (studentProfile: UserProfile) => void;
  stopImpersonating: () => void;
  isImpersonating: boolean;
  /** The staff user behind an impersonated student session; null when not impersonating. */
  staffUser: UserProfile | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const USER_STORAGE_KEY = 'auth_user';
const ADMIN_SESSION_STORAGE_KEY = 'admin_original_session';
const SELECTED_COURSE_STORAGE_KEY = 'selected_course';


export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [staffUser, setStaffUser] = useState<UserProfile | null>(null);
  const isImpersonating = staffUser !== null;
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem(USER_STORAGE_KEY);
      if (storedUser) {
        setUser(JSON.parse(storedUser));
      }
      const adminSession = sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
      if (adminSession) {
        setStaffUser(JSON.parse(adminSession));
      }
    } catch (error) {
      console.error("Failed to parse user from localStorage", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback(async (usernameOrEmail: string, password?: string) => {
    if (!password) {
      throw new Error("Password is required.");
    }

    try {
      const response = await fetch(`${LMS_API_URL}/users/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: usernameOrEmail,
          password: password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `Login failed with status: ${response.status}`);
      }

      if (data.user) {
        const apiUser = data.user;
        const userProfile: UserProfile = {
          id: apiUser.id,
          username: apiUser.username,
          name: `${apiUser.fname} ${apiUser.lname}`,
          email: apiUser.email,
          role: apiUser.userlevel === 'Student' ? 'student' : 'staff',
          userlevel: apiUser.userlevel, // Store the specific userlevel
          verification_status: apiUser.verification_status || 'Unverified',
          avatar: `https://placehold.co/100x100.png?text=${apiUser.fname.charAt(0)}${apiUser.lname.charAt(0)}`,
          joinedDate: apiUser.created_at,
        };

        setUser(userProfile);
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(userProfile));
        if (data.admin_token) localStorage.setItem(ADMIN_TOKEN_KEY, data.admin_token);
        else localStorage.removeItem(ADMIN_TOKEN_KEY);

        if (userProfile.role === 'staff') {
          router.push('/admin/dashboard');
        } else {
            const enrollments = await getStudentEnrollments(userProfile.username!);
            if (enrollments && enrollments.length > 1) {
                // If more than one course, go to selection page
                router.push('/dashboard/select-course');
            } else {
                 if (enrollments && enrollments.length === 1) {
                    // If only one, save it and go to dashboard
                    sessionStorage.setItem(SELECTED_COURSE_STORAGE_KEY, enrollments[0].course_code);
                } else {
                    // If none, clear any old selection
                    sessionStorage.removeItem(SELECTED_COURSE_STORAGE_KEY);
                }
                router.push('/dashboard');
            }
        }
        return;
      } else {
        throw new Error("Login failed: User data not found in response.");
      }
    } catch (error) {
      console.error("Login failed:", error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error("An unknown login error occurred.");
    }
  }, [router]);

  const logout = useCallback(() => {
    setUser(null);
    localStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(SELECTED_COURSE_STORAGE_KEY);
    sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    setStaffUser(null);
    // The next person who logs in here must not see the data of this one
    queryClient.clear();
    void deletePrivateData();
    router.push('/login');
  }, [router, queryClient]);

  const loginAsStudent = useCallback((studentProfile: UserProfile) => {
    if (user?.role !== 'staff') {
        throw new Error("Only staff members can impersonate students.");
    }
    sessionStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify(user));
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(studentProfile));
    setUser(studentProfile);
    setStaffUser(user);

    // Asynchronously resolve and populate student KYC verification status
    if (studentProfile.username) {
      getStudentKycStatus(studentProfile.username)
        .then((kyc) => {
          const docStat = (kyc?.status || '').toLowerCase();
          const userStat = (kyc?.user_verification_status || '').toLowerCase();
          if (docStat === 'approved' || docStat === 'verified' || userStat === 'verified' || userStat === 'approved') {
            const updatedProfile: UserProfile = {
              ...studentProfile,
              verification_status: 'Verified',
            };
            setUser(updatedProfile);
            localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updatedProfile));
          }
        })
        .catch(() => {});
    }

    router.push('/dashboard');
  }, [user, router]);

  const stopImpersonating = useCallback(() => {
    const adminSession = sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
    if (adminSession) {
        const adminProfile = JSON.parse(adminSession);
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(adminProfile));
        setUser(adminProfile);
        sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
        setStaffUser(null);
        router.push('/admin/manage/login-as');
    }
  }, [router]);


  const value = {
    user,
    login,
    logout,
    isLoading,
    isAuthenticated: !!user,
    loginAsStudent,
    stopImpersonating,
    isImpersonating,
    staffUser,
  };

  return (
    <AuthContext.Provider value={value}>
      {isImpersonating && <ImpersonationBanner onSwitchBack={stopImpersonating} studentName={user?.name || 'student'} />}
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

// Component to protect routes
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && !isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [mounted, isLoading, isAuthenticated, router]);

  // Handle hydration mismatch by ensuring the initial render matches the server (Preloader)
  if (!mounted || isLoading || !isAuthenticated) {
    return <Preloader message={mounted && !isLoading ? "Taking you to the login page..." : "Loading your dashboard..."} />;
  }

  return <>{children}</>;
}
