import { describe, expect, it } from "vitest";
import { nextTurn } from "./reveal";

describe("nextTurn", () => {
  it("lets items follow one another, and starts again after a pause", () => {
    expect([nextTurn(1000), nextTurn(1000), nextTurn(1000)]).toEqual([0, 35, 70]);
    expect(nextTurn(1020)).toBe(85);
    expect(nextTurn(5000)).toBe(0);
  });
  it("never lets an item wait longer than half a second", () => {
    const delays = Array.from({ length: 100 }, () => nextTurn(10_000));
    expect(Math.max(...delays)).toBe(500);
  });
});
