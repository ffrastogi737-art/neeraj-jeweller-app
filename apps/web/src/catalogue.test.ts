import { describe, expect, it } from "vitest";
import { cleanSearch, emptyDraft, MATERIALS, photoPaths, toRow, validateDraft, type Draft } from "./catalogue";

const draft = (over: Partial<Draft>): Draft => ({ ...emptyDraft("b"), ...over });

describe("materials per business", () => {
  it("Neeraj Jewellers offers real gold and silver only", () => {
    expect(MATERIALS.gold_silver.map((m) => m.value)).toEqual(["gold", "silver"]);
  });
  it("Radha Krishna Jewellers never offers gold or silver", () => {
    const values = MATERIALS.artificial.map((m) => m.value);
    expect(values).toEqual(["gold_plated", "imitation", "artificial", "other_artificial"]);
    expect(values).not.toContain("gold");
    expect(values).not.toContain("silver");
  });
});

describe("validateDraft", () => {
  it("saves a Neeraj gold product with only a name and material", () => {
    expect(validateDraft(draft({ name: "Ring", material: "gold" }), "gold_silver")).toEqual([]);
  });
  it("saves a Neeraj silver product with purity, HUID and weight", () => {
    expect(validateDraft(draft({ name: "Payal", material: "silver", purity: "925", huid: "AB12C3", weight_grams: "12.5" }), "gold_silver")).toEqual([]);
  });
  it("rejects artificial materials for Neeraj and real metal for Radha Krishna", () => {
    expect(validateDraft(draft({ name: "x", material: "imitation" }), "gold_silver")).toContain("Choose a material.");
    expect(validateDraft(draft({ name: "x", material: "gold" }), "artificial")).toContain("Choose a material.");
  });
  it("rejects purity or HUID on artificial jewellery", () => {
    expect(validateDraft(draft({ name: "x", material: "imitation", purity: "22K" }), "artificial")).toHaveLength(1);
    expect(validateDraft(draft({ name: "x", material: "gold_plated", huid: "AB12C3" }), "artificial")).toHaveLength(1);
  });
  it("rejects purity that does not match the metal and malformed HUIDs", () => {
    expect(validateDraft(draft({ name: "x", material: "gold", purity: "925" }), "gold_silver")).toHaveLength(1);
    for (const huid of ["ab12c3", "ABC12", "ABC1234"])
      expect(validateDraft(draft({ name: "x", material: "gold", huid }), "gold_silver")).toHaveLength(1);
  });
  it("rejects a missing name and impossible weights", () => {
    expect(validateDraft(draft({ material: "gold" }), "gold_silver")).toContain("Enter a product name.");
    for (const w of ["0", "-1", "10001", "abc"])
      expect(validateDraft(draft({ name: "x", material: "gold", weight_grams: w }), "gold_silver")).toHaveLength(1);
  });
});

describe("toRow and verified fields", () => {
  it("keeps empty optional fields empty and marks only filled fields as verified", () => {
    const row = toRow(draft({ name: " Ring ", material: "gold" }));
    expect(row).toMatchObject({ name: "Ring", purity: null, huid: null, weight_grams: null, category_id: null, attributes: {}, tags: [] });
    expect(row.verified_fields).toEqual(["name", "material"]);
  });
  it("marks typed details as verified", () => {
    const row = toRow(draft({ name: "Payal", material: "silver", purity: "925", weight_grams: "12.5", attributes: { colour: "Silver", stones: " " }, tags: "bridal, bridal, gift" }));
    expect(row.attributes).toEqual({ colour: "Silver" });
    expect(row.tags).toEqual(["bridal", "gift"]);
    expect(row.verified_fields).toEqual(["name", "material", "purity", "weight_grams", "attributes", "tags"]);
  });
});

describe("cleanSearch", () => {
  it("removes characters that could add PostgREST filters", () => {
    expect(cleanSearch("ring),status.eq.archived,(name")).toBe("ring status eq archived name");
    expect(cleanSearch("  jhumka  ")).toBe("jhumka");
  });
});

describe("photoPaths", () => {
  it("puts files under business/product folders, matching the storage rules", () => {
    expect(photoPaths("b1", "p1", "f1")).toEqual({ path: "b1/p1/f1.webp", thumb_path: "b1/p1/f1-thumb.webp" });
  });
});
