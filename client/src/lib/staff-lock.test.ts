import { describe, expect, it } from "vitest";
import { isTokenOf } from "./staff-lock";

const now = Date.UTC(2026, 11, 27);
const token = (id: number, endsIn: number) => `${id}.${now / 1000 + endsIn}.${"a".repeat(64)}`;

describe("isTokenOf", () => {
  it("accepts a token of this user that has not ended", () => {
    expect(isTokenOf(token(8, 60), 8, now)).toBe(true);
    expect(isTokenOf(token(8, 60), "8", now)).toBe(true);
  });
  it("refuses a missing, broken or ended token, and one of another user", () => {
    expect(isTokenOf(null, 8, now)).toBe(false);
    expect(isTokenOf("", 8, now)).toBe(false);
    expect(isTokenOf("8.99999999999", 8, now)).toBe(false);
    expect(isTokenOf(token(8, 0), 8, now)).toBe(false);
    expect(isTokenOf(token(9, 60), 8, now)).toBe(false);
  });
});
