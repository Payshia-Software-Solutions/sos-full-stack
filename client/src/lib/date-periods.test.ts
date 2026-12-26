import { describe, expect, it } from "vitest";
import { periodOf, rangeOf } from "./date-periods";

describe("date periods", () => {
  it("covers whole months, also on the 31st and over a new year", () => {
    expect(rangeOf("this_month", new Date(2027, 1, 10))).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(rangeOf("last_month", new Date(2027, 2, 31))).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(rangeOf("last_month", new Date(2027, 0, 1))).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("recognises a period from its days", () => {
    const now = new Date(2026, 11, 27);
    expect(periodOf({ from: "", to: "" }, now)).toBe("all");
    expect(periodOf({ from: "2026-12-01", to: "2026-12-31" }, now)).toBe("this_month");
    expect(periodOf({ from: "2026-11-01", to: "2026-11-30" }, now)).toBe("last_month");
    expect(periodOf({ from: "2026-11-01", to: "" }, now)).toBe("custom");
  });
});
