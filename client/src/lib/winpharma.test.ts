import { expect, it } from "vitest";
import { submittedAt } from "./winpharma";

it("reads the upload time from the file name, not the time that grading changes", () => {
  const sent = Math.floor(new Date(2026, 9, 25, 19, 3).getTime() / 1000);
  expect(submittedAt({ submission: `20261025_190249_${sent}_8603.jpg`, date_time: "2026-11-05 17:18:08.591969" })).toBe("2026-10-25 19:03");
  expect(submittedAt({ submission: "old-file.jpg", date_time: "2026-11-05 17:18:08.591969" })).toBe("2026-11-05 17:18");
});
