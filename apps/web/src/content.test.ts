import { describe, expect, it } from "vitest";
import { formatsFor, groupByDay, parseHashtags, toLocalInput, validatePost, type PostDraft } from "./content";

const post = (over: Partial<PostDraft> = {}): PostDraft => ({
  business_id: "b", product_id: "", channel: "instagram", format: "image", language: "en", caption: "Hello", hashtags: "", ...over,
});

describe("parseHashtags", () => {
  it("adds one #, splits on spaces and commas, and drops duplicates", () => {
    expect(parseHashtags("#gold, diwali  #Gold ##jhumka")).toEqual(["#gold", "#diwali", "#jhumka"]);
  });
  it("keeps Hindi hashtags", () => {
    expect(parseHashtags("सोना #दिवाली")).toEqual(["#सोना", "#दिवाली"]);
  });
  it("returns nothing for empty text", () => {
    expect(parseHashtags("  , ")).toEqual([]);
  });
});

describe("validatePost", () => {
  it("accepts a simple post", () => {
    expect(validatePost(post(), true)).toEqual([]);
  });
  it("allows an empty caption for a draft but not for approval", () => {
    expect(validatePost(post({ caption: "" }), false)).toEqual([]);
    expect(validatePost(post({ caption: " " }), true)).toHaveLength(1);
  });
  it("enforces Meta's caption and hashtag limits", () => {
    expect(validatePost(post({ caption: "x".repeat(2201) }), false)).toHaveLength(1);
    expect(validatePost(post({ hashtags: Array.from({ length: 31 }, (_, i) => `t${i}`).join(" ") }), false)).toHaveLength(1);
    expect(validatePost(post({ hashtags: Array.from({ length: 30 }, (_, i) => `t${i}`).join(" ") }), false)).toEqual([]);
  });
  it("rejects reels and stories on Google Business", () => {
    expect(validatePost(post({ channel: "google_business", format: "reel" }), false)).toHaveLength(1);
    expect(formatsFor("google_business").map((f) => f.value)).toEqual(["image", "text"]);
  });
  it("needs a business", () => {
    expect(validatePost(post({ business_id: "" }), false)).toContain("Choose a business.");
  });
});

describe("dates", () => {
  it("formats a local datetime-local value", () => {
    expect(toLocalInput(new Date(2026, 10, 1, 9, 5))).toBe("2026-11-01T09:05");
  });
  it("groups items by local day in order", () => {
    const at = (d: number, h: number) => new Date(2026, 10, d, h).toISOString();
    const groups = groupByDay([at(1, 9), at(1, 18), at(2, 10)], (x) => x);
    expect(groups.map((g) => g.items.length)).toEqual([2, 1]);
  });
});
