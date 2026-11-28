import { describe, expect, it } from "vitest";
import { COMBINED, friendlyAuthError, pickSelection, secondsUntilResend, type Business } from "./lib";

const neeraj: Business = { id: "n", slug: "neeraj", name: "Neeraj Jewellers", type: "gold_silver" };
const radha: Business = { id: "r", slug: "radha-krishna", name: "Radha Krishna Jewellers", type: "artificial" };

describe("pickSelection", () => {
  it("keeps a remembered business the user can still see", () => {
    expect(pickSelection("r", [neeraj, radha])).toBe("r");
  });
  it("drops a remembered business the user can no longer see", () => {
    expect(pickSelection("r", [neeraj])).toBe("n");
  });
  it("defaults to Combined when the user has both", () => {
    expect(pickSelection(null, [neeraj, radha])).toBe(COMBINED);
  });
  it("never offers Combined with only one business", () => {
    expect(pickSelection(COMBINED, [neeraj])).toBe("n");
  });
  it("returns null when the user has no businesses", () => {
    expect(pickSelection("n", [])).toBeNull();
  });
});

describe("secondsUntilResend", () => {
  it("allows sending when nothing was sent", () => expect(secondsUntilResend(null, 1000)).toBe(0));
  it("blocks for 60 seconds after a send", () => expect(secondsUntilResend(0, 10_000)).toBe(50));
  it("allows again after 60 seconds", () => expect(secondsUntilResend(0, 61_000)).toBe(0));
});

describe("friendlyAuthError", () => {
  it("explains the email rate limit", () => {
    expect(friendlyAuthError({ status: 429 })).toMatch(/wait up to an hour/);
    expect(friendlyAuthError({ code: "over_email_send_rate_limit" })).toMatch(/wait up to an hour/);
  });
  it("refuses unknown emails without creating accounts", () => {
    expect(friendlyAuthError({ code: "otp_disabled" })).toMatch(/cannot sign in/);
  });
  it("explains a wrong or expired code", () => {
    expect(friendlyAuthError({ code: "otp_expired" })).toMatch(/wrong or has expired/);
  });
});
