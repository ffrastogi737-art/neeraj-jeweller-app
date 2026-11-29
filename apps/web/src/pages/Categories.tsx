import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../supabase";
import { inWorkspace, type Business, type Workspace } from "../lib";

type Category = { id: string; business_id: string; parent_id: string | null; name: string };

function message(e: { code?: string }) {
  if (e.code === "23505") return "A category with that name already exists here.";
  if (e.code === "23503") return "This category still has products or subcategories. Move them first.";
  if (e.code === "23514") return "Names must be 1–60 characters, and subcategories cannot have their own subcategories.";
  if (e.code === "42501") return "You don't have permission to do that for this business.";
  return "Something went wrong. Please try again.";
}

function BusinessCategories({ business }: { business: Business }) {
  const [items, setItems] = useState<Category[] | null>(null);
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [error, setError] = useState("");

  const load = () =>
    supabase.from("categories").select("id, business_id, parent_id, name").eq("business_id", business.id).order("sort_order").order("name")
      .then(({ data, error }) => (error ? setError(message(error)) : setItems((data ?? []) as Category[])));
  useEffect(() => { load(); }, [business.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function add(e: FormEvent) {
    e.preventDefault();
    setError("");
    const { error } = await supabase.from("categories").insert({ business_id: business.id, name: name.trim(), parent_id: parent || null });
    if (error) return setError(message(error));
    setName("");
    load();
  }
  async function rename(c: Category) {
    const next = prompt("New name", c.name)?.trim();
    if (!next || next === c.name) return;
    const { error } = await supabase.from("categories").update({ name: next }).eq("id", c.id);
    error ? setError(message(error)) : load();
  }
  async function remove(c: Category) {
    if (!confirm(`Delete "${c.name}"?`)) return;
    const { data, error } = await supabase.from("categories").delete().eq("id", c.id).select("id");
    if (error) return setError(message(error));
    if (!data?.length) return setError("Only an owner can delete categories.");
    load();
  }

  const tops = items?.filter((c) => !c.parent_id) ?? [];
  const row = (c: Category, sub: boolean) => (
    <li key={c.id} className={`flex items-center justify-between gap-2 py-2 ${sub ? "pl-5 text-stone-700" : "font-medium"}`}>
      <span>{sub ? "— " : ""}{c.name}</span>
      <span className="flex gap-3 text-sm">
        <button type="button" onClick={() => rename(c)} className="text-forest underline">Rename</button>
        {business.role === "owner" && <button type="button" onClick={() => remove(c)} className="text-red-700 underline">Delete</button>}
      </span>
    </li>
  );

  return (
    <section className="rounded-2xl border border-gold/20 bg-white p-4">
      <h2 className="font-semibold">{business.name}</h2>
      {error && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-800">{error}</p>}
      {items === null ? <p className="py-2">Loading…</p> : (
        <ul className="divide-y divide-stone-100">
          {tops.length === 0 && <li className="py-2 text-sm text-stone-500">No categories yet.</li>}
          {tops.flatMap((c) => [row(c, false), ...items.filter((s) => s.parent_id === c.id).map((s) => row(s, true))])}
        </ul>
      )}
      <form onSubmit={add} className="mt-3 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor={`cat-${business.id}`}>New category name</label>
        <input id={`cat-${business.id}`} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required
               placeholder="New category" className="min-w-0 flex-1 rounded-lg border border-stone-300 px-3 py-2" />
        <select aria-label="Parent category" value={parent} onChange={(e) => setParent(e.target.value)} className="rounded-lg border border-stone-300 bg-white px-2 py-2 text-sm">
          <option value="">Top level</option>
          {tops.map((c) => <option key={c.id} value={c.id}>Under {c.name}</option>)}
        </select>
        <button className="rounded-lg bg-forest px-4 py-2 font-semibold text-white">Add</button>
      </form>
    </section>
  );
}

export default function Categories({ ws }: { ws: Workspace }) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold text-forest">Categories</h1>
      <p className="text-sm text-stone-600">Each business has its own categories, with one level of subcategories.</p>
      {inWorkspace(ws).map((b) => <BusinessCategories key={b.id} business={b} />)}
    </div>
  );
}
