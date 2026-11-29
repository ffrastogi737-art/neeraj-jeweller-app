import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { onLinkClick } from "../route";
import { COMBINED, inWorkspace, type Workspace } from "../lib";
import { cleanSearch, FIELD_LABEL, MATERIAL_LABEL, MATERIALS, type Material, type Status } from "../catalogue";
import { signedUrls } from "../photos";

const PAGE = 50;
const SORTS = {
  updated: { label: "Recently updated", column: "updated_at", ascending: false },
  newest: { label: "Newest", column: "created_at", ascending: false },
  name: { label: "Name A–Z", column: "name", ascending: true },
} as const;

type Row = { id: string; business_id: string; name: string; material: Material; purity: string | null; status: Status; category_id: string | null };
type Category = { id: string; business_id: string; parent_id: string | null; name: string };

export default function Catalogue({ ws }: { ws: Workspace }) {
  const shown = inWorkspace(ws);
  const single = ws.selected === COMBINED ? null : shown[0];
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"current" | Status>("current");
  const [material, setMaterial] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("updated");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [more, setMore] = useState(false);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState<Record<string, string[]>>({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");

  useEffect(() => { setMaterial(""); setCategory(""); }, [ws.selected]);

  useEffect(() => {
    let q = supabase.from("categories").select("id, business_id, parent_id, name").order("name");
    if (single) q = q.eq("business_id", single.id);
    q.then(({ data }) => setCategories((data ?? []) as Category[]));
  }, [ws.selected]); // eslint-disable-line react-hooks/exhaustive-deps

  async function load(offset: number) {
    setError("");
    const s = SORTS[sort];
    let query = supabase.from("products").select("id, business_id, name, material, purity, status, category_id")
      .order(s.column, { ascending: s.ascending }).order("id").range(offset, offset + PAGE);
    if (single) query = query.eq("business_id", single.id);
    query = status === "current" ? query.neq("status", "archived") : query.eq("status", status);
    if (material) query = query.eq("material", material);
    if (category) query = query.in("category_id", [category, ...categories.filter((c) => c.parent_id === category).map((c) => c.id)]);
    const term = cleanSearch(q);
    if (term) query = query.or(`name.ilike.*${term}*,description.ilike.*${term}*,huid.ilike.*${term}*`);
    const { data, error } = await query;
    if (error) return setError("Could not load products. Please try again.");
    const page = (data ?? []) as Row[];
    setMore(page.length > PAGE);
    const list = page.slice(0, PAGE);
    setRows((prev) => (offset ? [...(prev ?? []), ...list] : list));
    if (!list.length) return;
    const ids = list.map((r) => r.id);
    const [imgs, mem] = await Promise.all([
      supabase.from("product_images").select("product_id, thumb_path, sort_order").in("product_id", ids).order("sort_order"),
      supabase.from("product_memory").select("id, missing_information").in("id", ids),
    ]);
    const first = new Map<string, string>();
    for (const i of imgs.data ?? []) if (!first.has(i.product_id)) first.set(i.product_id, i.thumb_path);
    const urls = await signedUrls([...first.values()]);
    setThumbs((prev) => ({ ...prev, ...Object.fromEntries([...first].map(([pid, p]) => [pid, urls[p]]).filter(([, u]) => u)) }));
    setMissing((prev) => ({ ...prev, ...Object.fromEntries((mem.data ?? []).map((m) => [m.id, m.missing_information as string[]])) }));
  }

  useEffect(() => {
    setRows(null);
    const t = setTimeout(() => load(0), q ? 300 : 0);
    return () => clearTimeout(t);
  }, [ws.selected, q, status, material, category, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  const materials = single ? MATERIALS[single.type] : [...MATERIALS.gold_silver, ...MATERIALS.artificial];
  const nameOf = (id: string) => ws.businesses.find((b) => b.id === id)?.name ?? "";
  const select = "rounded-lg border border-stone-300 bg-white px-2 py-2 text-sm";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold text-forest">Product Catalogue</h1>
        <a href="/products/new" onClick={onLinkClick} className="flex min-h-11 items-center rounded-xl bg-forest px-4 text-sm font-semibold text-white">+ Add product</a>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="search" className="sr-only">Search products</label>
        <input id="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, description or HUID"
               className="w-full rounded-xl border border-stone-300 bg-white px-3 py-3" />
        <div className="flex flex-wrap gap-2">
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={select}>
            <option value="current">Active & drafts</option>
            <option value="active">Active</option>
            <option value="draft">Drafts</option>
            <option value="archived">Archived</option>
          </select>
          <select aria-label="Material" value={material} onChange={(e) => setMaterial(e.target.value)} className={select}>
            <option value="">All materials</option>
            {materials.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          {single && (
            <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className={select}>
              <option value="">All categories</option>
              {categories.filter((c) => !c.parent_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} className={select}>
            {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
      {rows === null && !error && <p>Loading…</p>}
      {rows?.length === 0 && (
        <p className="rounded-xl border border-dashed border-stone-300 bg-white p-4 text-stone-600">
          No products here yet. <a href="/products/new" onClick={onLinkClick} className="text-forest underline">Add a product</a>
        </p>
      )}

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows?.map((r) => (
          <li key={r.id}>
            <a href={`/products/${r.id}`} onClick={onLinkClick} className="flex gap-3 rounded-2xl border border-gold/20 bg-white p-3 hover:border-gold/50">
              {thumbs[r.id]
                ? <img src={thumbs[r.id]} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" loading="lazy" />
                : <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-xs text-stone-400">No photo</div>}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{r.name}</p>
                <p className="text-sm text-stone-600">{MATERIAL_LABEL[r.material]}{r.purity ? ` · ${r.purity}` : ""}</p>
                <div className="mt-1 flex flex-wrap gap-1 text-[11px]">
                  {ws.selected === COMBINED && <span className="rounded-full bg-forest/10 px-2 py-0.5 text-forest">{nameOf(r.business_id)}</span>}
                  {r.status !== "active" && <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">{r.status}</span>}
                  {missing[r.id]?.length ? (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">
                      Not yet known: {missing[r.id].map((f) => FIELD_LABEL[f] ?? f).join(", ")}
                    </span>
                  ) : null}
                </div>
              </div>
            </a>
          </li>
        ))}
      </ul>

      {more && rows && (
        <button onClick={() => load(rows.length)} className="self-center rounded-lg border border-stone-300 bg-white px-4 py-2">Load more</button>
      )}
    </div>
  );
}
