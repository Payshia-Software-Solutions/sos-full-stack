import { describe, expect, it } from "vitest";
import { isSnowSeason, snowsAt } from "./snow-season";

describe("snow season", () => {
  it.each([
    ["2026-11-30T23:59:00+05:30", false], ["2026-12-01T00:00:00+05:30", true], ["2026-12-31T23:59:00+05:30", true],
    ["2027-01-07T23:59:00+05:30", true], ["2027-01-08T00:00:00+05:30", false], ["2031-12-15T12:00:00+05:30", true], ["2027-07-01T12:00:00+05:30", false],
  ])("%s: %s", (date, expected) => expect(isSnowSeason(new Date(date))).toBe(expected));

  it("falls only on the chosen side", () => {
    const at = (path: string) => (["both", "admin", "student", "off", undefined] as const).map((place) => snowsAt(place, path));
    expect(at("/admin/tickets")).toEqual([true, true, false, false, false]);
    expect(at("/dashboard")).toEqual([true, false, true, false, false]);
  });
});
