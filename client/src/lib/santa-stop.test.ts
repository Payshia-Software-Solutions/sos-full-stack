import { describe, expect, it } from "vitest";
import { lastGap } from "./santa-stop";

describe("lastGap", () => {
  it("is everything when nothing is there", () => expect(lastGap([], 0, 1000, 350)).toEqual({ left: 0, right: 1000 }));
  it("is after the title", () => expect(lastGap([{ left: 0, right: 300 }], 0, 1000, 350)).toEqual({ left: 300, right: 1000 }));
  it("is between the title and the buttons", () =>
    expect(lastGap([{ left: 800, right: 1000 }, { left: 0, right: 300 }], 0, 1000, 350)).toEqual({ left: 300, right: 800 }));
  it("takes the last of two", () => expect(lastGap([{ left: 400, right: 500 }], 0, 1000, 350)).toEqual({ left: 500, right: 1000 }));
  it("is nothing when it is too narrow", () => expect(lastGap([{ left: 0, right: 300 }, { left: 600, right: 1000 }], 0, 1000, 350)).toBeNull());
  it("knows things that lie over one another or stick out", () =>
    expect(lastGap([{ left: -50, right: 700 }, { left: 100, right: 200 }, { left: 900, right: 1200 }], 0, 1000, 350)).toBeNull());
});
