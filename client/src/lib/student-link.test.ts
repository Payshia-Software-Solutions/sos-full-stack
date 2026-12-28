import { describe, expect, it } from "vitest";
import { backToList, studentLink } from "./student-link";

const fromOf = (link: string) => new URL(link, "https://example.com").searchParams.get("from");

describe("backToList", () => {
  it("goes back to the list with its filters", () => {
    const from = "/admin/manage/student-progress?batch=CPCC35&show=left%3ATest+01#students";
    expect(backToList(fromOf(studentLink("PA1", from)))).toEqual({ href: from, title: "Student Progress" });
    expect(backToList("/admin/manage/student-follow-up/12")?.title).toBe("Student Follow-up");
  });

  it("does not follow other addresses", () => {
    for (const from of [null, "", "https://example.com", "//example.com/admin/manage/student-progress", "javascript:alert(1)", "/admin/manage/student-progress/../x"]) expect(backToList(from)).toBeNull();
  });
});
