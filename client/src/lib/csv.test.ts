import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("quotes every cell and doubles quotes inside", () => {
    expect(toCsv<{ a: string | null; b: number }>([["A", (r) => r.a], ["B", (r) => r.b]], [{ a: 'x "y", z', b: 2 }, { a: null, b: 0 }]))
      .toBe('"A","B"\n"x ""y"", z","2"\n"","0"');
  });
});
