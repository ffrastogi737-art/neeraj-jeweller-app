// App-side mirror of the database rules (supabase/migrations/20261201000000_catalogue.sql).
// The database is the authority; these only give friendly messages before saving.
import type { BusinessType } from "./lib";

export type Material = "gold" | "silver" | "gold_plated" | "imitation" | "artificial" | "other_artificial";
export type Status = "draft" | "active" | "archived";

export const MATERIALS: Record<BusinessType, { value: Material; label: string }[]> = {
  gold_silver: [{ value: "gold", label: "Gold" }, { value: "silver", label: "Silver" }],
  artificial: [
    { value: "gold_plated", label: "Gold-plated" },
    { value: "imitation", label: "Imitation" },
    { value: "artificial", label: "Artificial" },
    { value: "other_artificial", label: "Other artificial" },
  ],
};
export const PURITY: Partial<Record<Material, string[]>> = {
  gold: ["24K", "23K", "22K", "20K", "18K", "14K"],
  silver: ["999", "990", "970", "925", "900", "800"],
};
export const HUID_RE = /^[A-Z0-9]{6}$/;
export const ATTRIBUTE_KEYS = ["stones", "colour", "occasion", "gender", "size", "finish"] as const;
export const MAX_TAGS = 20;

export const MATERIAL_LABEL = Object.fromEntries(
  Object.values(MATERIALS).flat().map((m) => [m.value, m.label]),
) as Record<Material, string>;

export const FIELD_LABEL: Record<string, string> = {
  name: "Name", category_id: "Category", material: "Material", purity: "Purity", huid: "HUID",
  weight_grams: "Weight", description: "Description", attributes: "Details", tags: "Tags", photo: "Photo",
};

export type Draft = {
  business_id: string;
  category_id: string;
  name: string;
  material: Material | "";
  purity: string;
  huid: string;
  weight_grams: string;
  description: string;
  attributes: Partial<Record<(typeof ATTRIBUTE_KEYS)[number], string>>;
  tags: string;
  status: Status;
};

export const emptyDraft = (business_id = ""): Draft => ({
  business_id, category_id: "", name: "", material: "", purity: "", huid: "",
  weight_grams: "", description: "", attributes: {}, tags: "", status: "active",
});

export const parseTags = (s: string) => [...new Set(s.split(",").map((t) => t.trim()).filter(Boolean))];

/** Problems that would block saving. Optional details are never required. */
export function validateDraft(d: Draft, type: BusinessType): string[] {
  const errors: string[] = [];
  const name = d.name.trim();
  if (!name) errors.push("Enter a product name.");
  if (name.length > 120) errors.push("Name must be 120 characters or fewer.");
  if (!MATERIALS[type].some((m) => m.value === d.material)) errors.push("Choose a material.");
  const metal = d.material === "gold" || d.material === "silver";
  if (d.purity && !(metal && PURITY[d.material as Material]?.includes(d.purity))) errors.push("Choose a purity that matches the material.");
  if (d.huid && !(metal && HUID_RE.test(d.huid))) errors.push("HUID must be 6 capital letters or digits (gold or silver only).");
  if (d.weight_grams) {
    const w = Number(d.weight_grams);
    if (!(w > 0 && w <= 10000)) errors.push("Weight must be more than 0 and at most 10,000 g.");
  }
  if (d.description.length > 4000) errors.push("Description must be 4,000 characters or fewer.");
  if (parseTags(d.tags).length > MAX_TAGS) errors.push(`Use at most ${MAX_TAGS} tags.`);
  return errors;
}

export type ProductRow = {
  category_id: string | null; name: string; description: string; material: Material | ""; purity: string | null;
  huid: string | null; weight_grams: number | null; attributes: Record<string, string>; tags: string[]; status: Status;
};

/** The row sent to the database. Empty optional fields become NULL/empty, never guesses. */
export function toRow(d: Draft): ProductRow & { verified_fields: string[] } {
  const attributes = Object.fromEntries(
    Object.entries(d.attributes).map(([k, v]) => [k, v?.trim() ?? ""]).filter(([, v]) => v),
  );
  const row: ProductRow = {
    category_id: d.category_id || null,
    name: d.name.trim(),
    description: d.description.trim(),
    material: d.material,
    purity: d.purity || null,
    huid: d.huid.trim() || null,
    weight_grams: d.weight_grams ? Number(d.weight_grams) : null,
    attributes,
    tags: parseTags(d.tags),
    status: d.status,
  };
  return { ...row, verified_fields: verifiedFields(row) };
}

/** Fields the owner typed or chose are user-confirmed facts; empty ones are not. */
export function verifiedFields(row: ProductRow): string[] {
  const filled: [string, unknown][] = [
    ["name", row.name], ["category_id", row.category_id], ["material", row.material], ["purity", row.purity],
    ["huid", row.huid], ["weight_grams", row.weight_grams], ["description", row.description],
    ["attributes", Object.keys(row.attributes).length ? row.attributes : null], ["tags", row.tags.length ? row.tags : null],
  ];
  return filled.filter(([, v]) => v !== null && v !== "").map(([k]) => k);
}

/** Strip characters that have meaning inside a PostgREST or() filter, so search text cannot add filters. */
export const cleanSearch = (q: string) => q.replace(/[,()*%\\"':.]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

export const photoPaths = (businessId: string, productId: string, fileId: string) => ({
  path: `${businessId}/${productId}/${fileId}.webp`,
  thumb_path: `${businessId}/${productId}/${fileId}-thumb.webp`,
});
