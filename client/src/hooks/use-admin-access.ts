"use client";

import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { getAdminAccess } from "@/lib/actions/admin-access";
import { canOpenAdminPath, type AdminAccess } from "@/lib/admin-pages";

const cacheKey = (staffId: string) => `admin_access_${staffId}`;

const readCached = (staffId: string | undefined): AdminAccess | undefined => {
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey(staffId ?? "")) ?? "null");
    const valid = cached && (cached.pages === null || Array.isArray(cached.pages));
    return valid ? cached : undefined;
  } catch {
    return undefined;
  }
};

const fetchAccess = async (staffId: string) => {
  const access = await getAdminAccess(staffId);
  try {
    localStorage.setItem(cacheKey(staffId), JSON.stringify(access));
  } catch {
    // Storage is full or blocked: the next page load waits for the API instead
  }
  return access;
};

/** What the signed-in staff user may open. While viewing as a student, the staff user's own access applies. */
export function useAdminAccess() {
  const { user, staffUser } = useAuth();
  const staffId = (staffUser ?? user)?.id;

  const { data: access, isError, error, refetch } = useQuery({
    queryKey: ["admin-access", staffId],
    queryFn: () => fetchAccess(staffId!),
    enabled: !!staffId && (staffUser ?? user)?.role === "staff",
    // Start from the last known access so pages do not wait for the API; age 0 makes it refetch at once
    initialData: () => readCached(staffId),
    initialDataUpdatedAt: 0,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });

  const can = useCallback((href: string) => canOpenAdminPath(access, href), [access]);

  return { access, can, isError, error, refetch };
}
