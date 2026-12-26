/** Where the snow falls. An Admin chooses it in Settings. */
export const SNOW_PLACES = {
  both: "Admin and student sides",
  admin: "Admin side only",
  student: "Student side only",
  off: "Nowhere",
} as const;
export type SnowPlace = keyof typeof SNOW_PLACES;

const MONTH_AND_DAY = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Colombo", month: "numeric", day: "numeric" });

/** Every year from 1 December to 7 January, in Sri Lanka time. */
export const isSnowSeason = (date: Date): boolean => {
  const [month, day] = MONTH_AND_DAY.format(date).split("/").map(Number);
  return month === 12 || (month === 1 && day <= 7);
};

export const snowsAt = (place: SnowPlace | undefined, pathname: string): boolean =>
  place === "both" || place === (pathname.startsWith("/admin") ? "admin" : "student");
