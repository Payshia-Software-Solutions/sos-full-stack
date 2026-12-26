import { describe, expect, it } from "vitest";
import { compareProfile, requestName, type ProfileEditRequest } from "./profile-edits";
import type { UserFullDetails } from "./types";

const request: ProfileEditRequest = {
  id: 1, username: "PA1", updated_at: "2026-12-27 10:00:00",
  first_name: "Sample ", last_name: "Student", birth_day: "2000-01-02T00:00:00", district: 1, telephone_2: null, city: "Galle",
};
const current = { first_name: "Sample", last_name: "Learner", birth_day: "2000-01-02", district: 0, telephone_2: "0710000000", city: "Galle" } as unknown as UserFullDetails;

describe("compareProfile", () => {
  it("finds real changes only, and values that would be removed", () => {
    const changes = compareProfile(request, current, { "1": "Ampara" }).filter((field) => field.changed);
    expect(changes.map(({ label, before, after }) => [label, before, after])).toEqual([
      ["Last name", "Learner", "Student"],
      ["Phone 2", "0710000000", ""],
      ["District", "", "Ampara"],
    ]);
  });

  it("names a request", () => {
    expect(requestName(request)).toBe("Sample Student");
    expect(requestName({ id: 2, username: "PA2", updated_at: "" })).toBe("PA2");
  });
});
