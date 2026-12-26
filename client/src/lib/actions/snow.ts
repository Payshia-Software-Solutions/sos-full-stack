import { ADMIN_TOKEN_KEY } from "@/lib/actions/ai";
import { LMS_API_URL } from "@/lib/config";
import type { SnowPlace } from "@/lib/snow-season";

const request = async (init: RequestInit): Promise<SnowPlace> => {
  const response = await fetch(`${LMS_API_URL}/snow-settings/`, { cache: "no-store", ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.place) throw new Error(body?.error || "The snow setting did not work. Try again.");
  return body.place;
};

export const getSnowPlace = () => request({});

export const saveSnowPlace = (place: SnowPlace) =>
  request({
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Admin-Token": localStorage.getItem(ADMIN_TOKEN_KEY) ?? "" },
    body: JSON.stringify({ place }),
  });
