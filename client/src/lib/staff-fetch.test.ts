import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/config", () => ({ LMS_API_URL: "https://api.test/server" }));

import { withStaffLogin } from "./staff-fetch";

const sent = (url: string, init?: RequestInit, token: string | null = "secret") =>
  new Headers(withStaffLogin(url, init, token)?.headers).get("X-Admin-Token");

describe("withStaffLogin", () => {
  it("adds the login to changes on our own API and keeps the other headers", () => {
    const init = { method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}" };
    const result = withStaffLogin("https://api.test/server/delivery_orders/1/", init, "secret");
    expect(new Headers(result?.headers).get("Content-Type")).toBe("application/json");
    expect(result?.body).toBe("{}");
    expect(sent("https://api.test/server/x/", { method: "delete" })).toBe("secret");
  });

  it("never sends the login to another site", () => {
    expect(sent("https://other.test/x", { method: "POST" })).toBeNull();
    expect(sent("https://api.test/server.evil.test/x", { method: "POST" })).toBeNull();
    expect(sent("/api/local", { method: "POST" })).toBeNull();
  });

  it("leaves reads and requests without a login alone", () => {
    expect(sent("https://api.test/server/x/")).toBeNull();
    expect(sent("https://api.test/server/x/", { method: "POST" }, null)).toBeNull();
  });

  it("keeps a login that the request already has", () => {
    expect(sent("https://api.test/server/x/", { method: "POST", headers: { "X-Admin-Token": "own" } })).toBe("own");
  });
});
