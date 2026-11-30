import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { supabase } from "../supabase";
import { navigate, onLinkClick } from "../route";
import { COMBINED, type Workspace } from "../lib";
import {
  ATTRIBUTE_KEYS, emptyDraft, FIELD_LABEL, HUID_RE, MATERIALS, PURITY, toRow, validateDraft, type Draft, type Material,
} from "../catalogue";
import { addPhoto, removePhotos, signedUrls, type Photo } from "../photos";

type Category = { id: string; parent_id: string | null; name: string };

/** Database errors in plain words. Rule violations carry our own trigger/check text. */
function dbMessage(e: { code?: string; message?: string }) {
  if (e.code === "42501") return "You don't have permission to do that for this business.";
  if (e.code === "23503") return "That category belongs to a different business or no longer exists.";
  if (e.code === "23514") return `This doesn't match the product rules${e.message?.includes("violates check") ? "." : `: ${e.message}`}`;
  return "Something went wrong. Please try again.";
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium">{label}{hint && <span className="font-normal text-stone-500"> · {hint}</span>}</span>
      {children}
    </label>
  );
}

export function Choice<T extends string>({ legend, name, value, options, onChange }: {
  legend: string; name: string; value: string; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="pb-1.5 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.value} className={`flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-medium
            has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-forest/40 ${
            value === o.value ? "border-forest bg-forest text-white" : "border-stone-300 bg-white text-stone-700 hover:border-gold"}`}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function ProductForm({ ws, productId }: { ws: Workspace; productId: string | null }) {
  const single = ws.selected === COMBINED ? null : ws.selected;
  const [draft, setDraft] = useState<Draft | null>(productId ? null : emptyDraft(single ?? ""));
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<File[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [missing, setMissing] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!productId) setDraft((d) => (d && d.business_id !== (single ?? "") ? { ...d, business_id: single ?? "", material: "", purity: "", huid: "", category_id: "" } : d));
  }, [single, productId]);

  const business = ws.businesses.find((b) => b.id === draft?.business_id);
  const isOwner = business?.role === "owner";
  const previews = useMemo(() => pending.map((f) => URL.createObjectURL(f)), [pending]);
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);

  async function loadPhotos(id: string) {
    const { data } = await supabase.from("product_images").select("id, path, thumb_path, sort_order").eq("product_id", id).order("sort_order");
    const list = (data ?? []) as Photo[];
    setPhotos(list);
    setUrls(await signedUrls(list.map((p) => p.thumb_path)));
    const mem = await supabase.from("product_memory").select("missing_information").eq("id", id).maybeSingle();
    setMissing((mem.data?.missing_information as string[]) ?? []);
  }

  useEffect(() => {
    if (!productId) return;
    supabase.from("products").select("*").eq("id", productId).maybeSingle().then(({ data, error }) => {
      if (error || !data) return setErrors(["This product was not found, or it belongs to a business you can't see."]);
      setDraft({
        business_id: data.business_id, category_id: data.category_id ?? "", name: data.name, material: data.material,
        purity: data.purity ?? "", huid: data.huid ?? "", weight_grams: data.weight_grams?.toString() ?? "",
        description: data.description, attributes: data.attributes ?? {}, tags: (data.tags ?? []).join(", "), status: data.status,
      });
      loadPhotos(productId);
    });
  }, [productId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!draft?.business_id) return setCategories([]);
    supabase.from("categories").select("id, parent_id, name").eq("business_id", draft.business_id).order("sort_order").order("name")
      .then(({ data }) => setCategories((data ?? []) as Category[]));
  }, [draft?.business_id]);

  if (!draft) return errors.length ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{errors[0]}</p> : <p>Loading…</p>;

  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const metal = draft.material === "gold" || draft.material === "silver";
  const purities = PURITY[draft.material as Material] ?? [];

  function chooseMaterial(material: Material | "") {
    const keepPurity = PURITY[material as Material]?.includes(draft!.purity);
    const isMetal = material === "gold" || material === "silver";
    set({ material, purity: keepPurity ? draft!.purity : "", huid: isMetal ? draft!.huid : "" });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!business) return setErrors(["Choose a business."]);
    const problems = validateDraft(draft!, business.type);
    setErrors(problems);
    if (problems.length) return;
    setBusy(true);
    setNotice("");
    const row = toRow(draft!);
    const res = productId
      ? await supabase.from("products").update(row).eq("id", productId).select("id").single()
      : await supabase.from("products").insert({ business_id: business.id, ...row }).select("id").single();
    if (res.error || !res.data) {
      setBusy(false);
      return setErrors([dbMessage(res.error ?? {})]);
    }
    const id = res.data.id as string;
    const failed: string[] = [];
    for (const [i, file] of pending.entries()) {
      try {
        await addPhoto(business.id, id, file, photos.length + i);
      } catch (err) {
        failed.push(`${file.name}: ${(err as Error).message}`);
      }
    }
    setPending([]);
    setBusy(false);
    if (failed.length) setErrors(["The product was saved, but some photos were not:", ...failed]);
    if (!productId) return navigate(`/products/${id}`, true);
    await loadPhotos(id);
    if (!failed.length) setNotice("Saved.");
  }

  async function setStatus(status: Draft["status"]) {
    setBusy(true);
    const { error } = await supabase.from("products").update({ status }).eq("id", productId!);
    setBusy(false);
    if (error) return setErrors([dbMessage(error)]);
    set({ status });
    setNotice(status === "archived" ? "Archived. It's hidden from the catalogue until restored." : "Restored.");
  }

  async function removeOne(p: Photo) {
    if (!confirm("Remove this photo?")) return;
    try {
      await removePhotos([p]);
      await loadPhotos(productId!);
    } catch (err) {
      setErrors([(err as Error).message]);
    }
  }

  async function deleteProduct() {
    if (!confirm(`Permanently delete "${draft!.name}" and its photos? This cannot be undone. Archive keeps it instead.`)) return;
    setBusy(true);
    try {
      // A product used in a post cannot be deleted; check before removing its photos so nothing is lost.
      const used = await supabase.from("content_items").select("id").eq("product_id", productId!).limit(1);
      if (used.data?.length) throw new Error("This product is used in a post. Archive it instead.");
      await removePhotos(photos);
      const { data, error } = await supabase.from("products").delete().eq("id", productId!).select("id");
      if (error || !data?.length) throw new Error(error ? dbMessage(error) : "Only an owner can permanently delete a product.");
      navigate("/products", true);
    } catch (err) {
      setBusy(false);
      setErrors([(err as Error).message]);
    }
  }

  const input = "w-full rounded-xl border border-stone-300 bg-white px-3 py-3 text-base focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/20";
  const tops = categories.filter((c) => !c.parent_id);

  return (
    <form onSubmit={save} className="flex flex-col gap-5" noValidate>
      <div className="flex items-center justify-between gap-2">
        <a href="/products" onClick={onLinkClick} className="text-sm text-stone-600 underline">← Catalogue</a>
        {draft.status === "archived" && <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs">Archived</span>}
      </div>
      <h1 className="text-2xl font-semibold text-forest">{productId ? "Edit product" : "Add product"}</h1>

      {missing.length > 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Not yet known: {missing.map((f) => FIELD_LABEL[f] ?? f).join(", ")}. Optional — add them when you have them; never guess.
        </p>
      )}
      {errors.length > 0 && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{errors.map((e) => <p key={e}>{e}</p>)}</div>
      )}
      {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{notice}</p>}

      {!productId && !single ? (
        <Choice legend="Which business is this for?" name="business" value={draft.business_id}
                options={ws.businesses.map((b) => ({ value: b.id, label: b.name }))}
                onChange={(v) => set({ business_id: v, material: "", purity: "", huid: "", category_id: "" })} />
      ) : business && (
        <p className="self-start rounded-full bg-gold-soft/60 px-3 py-1 text-sm font-medium text-forest">{business.name}</p>
      )}

      <Field label="Name">
        <input className={input} value={draft.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} required />
      </Field>

      {business && (
        <Choice legend="Material" name="material" value={draft.material} options={MATERIALS[business.type]} onChange={chooseMaterial} />
      )}

      {business && (
        <Field label="Category" hint="optional">
          <select className={input} value={draft.category_id} onChange={(e) => set({ category_id: e.target.value })}>
            <option value="">No category</option>
            {tops.map((c) => [
              <option key={c.id} value={c.id}>{c.name}</option>,
              ...categories.filter((s) => s.parent_id === c.id).map((s) => <option key={s.id} value={s.id}>{"  — " + s.name}</option>),
            ])}
          </select>
        </Field>
      )}

      {metal && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Purity" hint="optional">
            <select className={input} value={draft.purity} onChange={(e) => set({ purity: e.target.value })}>
              <option value="">Not known</option>
              {purities.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
          <Field label="HUID" hint="optional">
            <input className={input} value={draft.huid} maxLength={6} autoCapitalize="characters"
                   onChange={(e) => set({ huid: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })}
                   aria-invalid={draft.huid !== "" && !HUID_RE.test(draft.huid)} />
          </Field>
        </div>
      )}

      <Field label="Weight (grams)" hint="optional">
        <input className={input} inputMode="decimal" value={draft.weight_grams}
               onChange={(e) => set({ weight_grams: e.target.value.replace(/[^0-9.]/g, "") })} />
      </Field>

      <Field label="Description" hint="optional">
        <textarea className={input} rows={3} maxLength={4000} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>

      <fieldset className="flex flex-col gap-2">
        <legend className="pb-1 text-sm font-medium">Details <span className="font-normal text-stone-500">· optional</span></legend>
        <div className="grid grid-cols-2 gap-3">
          {ATTRIBUTE_KEYS.map((k) => (
            <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
              <input className={input} maxLength={80} value={draft.attributes[k] ?? ""}
                     onChange={(e) => set({ attributes: { ...draft.attributes, [k]: e.target.value } })} />
            </Field>
          ))}
        </div>
      </fieldset>

      <Field label="Tags" hint="optional, comma separated">
        <input className={input} value={draft.tags} onChange={(e) => set({ tags: e.target.value })} />
      </Field>

      {draft.status !== "archived" && (
        <Field label="Status">
          <select className={input} value={draft.status} onChange={(e) => set({ status: e.target.value as Draft["status"] })}>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
          </select>
        </Field>
      )}

      <section className="flex flex-col gap-2" aria-labelledby="photos-label">
        <p id="photos-label" className="text-sm font-medium">Photos <span className="font-normal text-stone-500">· real product photos, resized only</span></p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((p, i) => (
            <div key={p.id} className="relative overflow-hidden rounded-xl border border-gold/20 bg-white">
              {urls[p.thumb_path]
                ? <img src={urls[p.thumb_path]} alt={`Photo ${i + 1}`} className="aspect-square w-full object-cover" />
                : <div className="aspect-square w-full bg-stone-100" />}
              {i === 0 && <span className="absolute bottom-1.5 left-1.5 rounded-full bg-forest/90 px-2 py-0.5 text-[10px] font-medium text-white">Cover</span>}
              <button type="button" onClick={() => removeOne(p)} disabled={busy} aria-label={`Remove photo ${i + 1}`}
                      className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-red-700 shadow">✕</button>
            </div>
          ))}
          {previews.map((src, i) => (
            <div key={src} className="relative overflow-hidden rounded-xl border border-dashed border-gold/60 bg-white">
              <img src={src} alt={`New photo ${i + 1}`} className="aspect-square w-full object-cover" />
              <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] text-white">Uploads on save</span>
              <button type="button" onClick={() => setPending(pending.filter((_, j) => j !== i))} aria-label={`Remove new photo ${i + 1}`}
                      className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-red-700 shadow">✕</button>
            </div>
          ))}
          <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gold/50 bg-white text-forest
                            has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-forest/40">
            <span className="text-2xl leading-none">+</span>
            <span className="text-xs font-medium">Add photos</span>
            <input type="file" accept="image/*" multiple className="sr-only"
                   onChange={(e) => { setPending([...pending, ...Array.from(e.target.files ?? [])]); e.target.value = ""; }} />
          </label>
        </div>
        <p className="text-xs text-stone-500">Camera or gallery. Photos are only resized — never retouched.</p>
      </section>

      {productId && (
        <div className="flex flex-wrap gap-3 border-t border-gold/20 pt-4">
          {draft.status === "archived"
            ? <button type="button" disabled={busy} onClick={() => setStatus("active")} className="min-h-11 rounded-xl border border-stone-300 bg-white px-4">Restore</button>
            : <button type="button" disabled={busy} onClick={() => setStatus("archived")} className="min-h-11 rounded-xl border border-stone-300 bg-white px-4">Archive</button>}
          {isOwner && (
            <button type="button" disabled={busy} onClick={deleteProduct} className="min-h-11 rounded-xl border border-red-300 bg-white px-4 text-red-700">
              Delete permanently
            </button>
          )}
        </div>
      )}

      {/* Save stays reachable: pinned just above the phone's bottom bar, at the page bottom on desktop. */}
      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 -mx-4 mt-2 border-t border-gold/20 bg-cream/95 px-4 py-3 backdrop-blur md:bottom-0">
        <button type="submit" disabled={busy}
                className="min-h-12 w-full rounded-xl bg-forest px-4 text-lg font-semibold text-white shadow-sm disabled:opacity-50 md:w-auto md:min-w-48">
          {busy ? "Saving…" : "Save product"}
        </button>
      </div>
    </form>
  );
}
