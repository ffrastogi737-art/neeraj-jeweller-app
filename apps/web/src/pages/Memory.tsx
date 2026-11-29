import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { onLinkClick } from "../route";
import { COMBINED, inWorkspace, type Workspace } from "../lib";
import { FIELD_LABEL } from "../catalogue";

type Mem = { id: string; business_id: string; verified_facts: Record<string, unknown>; suggestions: Record<string, { value: unknown; confidence: number }>; missing_information: string[]; photo_count: number };

export default function Memory({ ws }: { ws: Workspace }) {
  const [items, setItems] = useState<(Mem & { name: string })[] | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [error, setError] = useState("");
  const ids = inWorkspace(ws).map((b) => b.id);

  useEffect(() => {
    setItems(null);
    let q = supabase.from("product_memory").select("id, business_id, verified_facts, suggestions, missing_information, photo_count")
      .neq("status", "archived").order("updated_at", { ascending: false }).limit(200).in("business_id", ids);
    if (onlyMissing) q = q.not("missing_information", "eq", "{}");
    q.then(async ({ data, error }) => {
      if (error) return setError("Could not load product memory. Please try again.");
      const mem = (data ?? []) as Mem[];
      const names = mem.length ? (await supabase.from("products").select("id, name").in("id", mem.map((m) => m.id))).data ?? [] : [];
      const byId = new Map(names.map((n) => [n.id, n.name as string]));
      setItems(mem.map((m) => ({ ...m, name: byId.get(m.id) ?? "" })));
    });
  }, [ws.selected, onlyMissing]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold text-forest">Product Memory</h1>
      <p className="text-sm text-stone-600">
        What the platform knows about each product. <strong>Verified</strong> facts were entered or confirmed by you.
        AI <strong>suggestions</strong> are kept separate with a confidence score and are never treated as facts.
        Missing details never block saving.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} /> Only products with missing details
      </label>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
      {items === null && !error && <p>Loading…</p>}
      {items?.length === 0 && <p className="rounded-xl border border-dashed border-stone-300 bg-white p-4 text-stone-600">Nothing to show.</p>}
      <ul className="flex flex-col gap-2">
        {items?.map((m) => (
          <li key={m.id}>
            <a href={`/products/${m.id}`} onClick={onLinkClick} className="block rounded-2xl border border-gold/20 bg-white p-3 hover:border-gold/50">
              <p className="font-semibold">{m.name}</p>
              {ws.selected === COMBINED && <p className="text-xs text-stone-500">{ws.businesses.find((b) => b.id === m.business_id)?.name}</p>}
              <p className="mt-1 text-sm text-stone-600">
                {Object.keys(m.verified_facts).length} verified facts · {Object.keys(m.suggestions).length} AI suggestions · {m.photo_count} photos
              </p>
              {m.missing_information.length > 0 && (
                <p className="mt-1 text-sm text-amber-800">Not yet known: {m.missing_information.map((f) => FIELD_LABEL[f] ?? f).join(", ")}</p>
              )}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
