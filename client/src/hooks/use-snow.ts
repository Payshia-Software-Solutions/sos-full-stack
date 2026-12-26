"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { getSnowPlace } from "@/lib/actions/snow";
import { isSnowSeason, snowsAt } from "@/lib/snow-season";

export const SNOW_PLACE_KEY = ["snow-place"];
/** The name is from when only the AI Assistant had snow. */
const STORAGE_KEY = "ai-snow";
const listeners = new Set<() => void>();
let current: boolean | undefined;

const readOn = () => {
  if (current !== undefined) return current;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    current = saved ? saved === "on" : !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    current = true;
  }
  return current;
};

const saveOn = (on: boolean) => {
  current = on;
  try {
    localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // Storage is full or blocked: the choice lasts until the page is reloaded
  }
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** `available`: it is the season and an Admin lets it snow on this side. `on`: this user also wants to see it. */
export function useSnow() {
  const pathname = usePathname();
  const season = isSnowSeason(new Date());
  const { data: place } = useQuery({ queryKey: SNOW_PLACE_KEY, queryFn: getSnowPlace, enabled: season, staleTime: 5 * 60_000, retry: 1 });
  const wanted = useSyncExternalStore(subscribe, readOn, () => false);
  const available = season && snowsAt(place, pathname);
  return { available, on: available && wanted, toggle: () => saveOn(!wanted) };
}
