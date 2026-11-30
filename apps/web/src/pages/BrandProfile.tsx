import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { inWorkspace, type Business, type Workspace } from "../lib";
import { LANGUAGES, NOT_READY, notReady, parseHashtags, type Language } from "../content";
import { Field } from "./ProductForm";

type Profile = { business_id: string; tone: string; languages: Language[]; festivals: string[]; never_say: string[]; default_hashtags: string[] };

const list = (text: string) => [...new Set(text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean))];

/** One card per business in the workspace. Only the owner can save. */
export default function BrandProfile({ ws }: { ws: Workspace }) {
  const shown = inWorkspace(ws);
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setProfiles(null);
    supabase.from("brand_profiles").select("business_id, tone, languages, festivals, never_say, default_hashtags")
      .in("business_id", shown.map((b) => b.id))
      .then(({ data, error }) => {
        if (error) return setError(notReady(error) ? NOT_READY : "Could not load the brand profile. Please try again.");
        setProfiles((data ?? []) as Profile[]);
      });
  }, [ws.selected]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold text-forest">Brand profile</h1>
      <p className="text-sm text-stone-600">How each shop speaks. Future AI drafts follow this; only the owner can change it.</p>
      {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">{error}</p>}
      {profiles === null && !error && <p>Loading…</p>}
      {profiles?.map((p) => {
        const b = shown.find((x) => x.id === p.business_id);
        return b && <ProfileCard key={p.business_id} business={b} profile={p} />;
      })}
    </div>
  );
}

function ProfileCard({ business, profile }: { business: Business; profile: Profile }) {
  const owner = business.role === "owner";
  const [tone, setTone] = useState(profile.tone);
  const [languages, setLanguages] = useState<Language[]>(profile.languages);
  const [festivals, setFestivals] = useState(profile.festivals.join(", "));
  const [neverSay, setNeverSay] = useState(profile.never_say.join("\n"));
  const [hashtags, setHashtags] = useState(profile.default_hashtags.join(" "));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const input = "w-full rounded-xl border border-stone-300 bg-white px-3 py-3 text-base focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/20 disabled:bg-stone-50";

  async function save() {
    const tags = parseHashtags(hashtags);
    if (!languages.length) return setMsg({ ok: false, text: "Choose at least one language." });
    if (tags.length > 30) return setMsg({ ok: false, text: "Use at most 30 default hashtags." });
    setBusy(true);
    const { data, error } = await supabase.from("brand_profiles")
      .update({ tone: tone.trim(), languages, festivals: list(festivals), never_say: list(neverSay), default_hashtags: tags })
      .eq("business_id", business.id).select("business_id");
    setBusy(false);
    setMsg(error || !data?.length ? { ok: false, text: "Could not save. Only the owner can change the brand profile." } : { ok: true, text: "Saved." });
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-gold/25 bg-[#fffdf9] p-4" aria-label={business.name}>
      <h2 className="font-serif text-xl text-forest">{business.name}</h2>
      <fieldset disabled={!owner || busy} className="flex flex-col gap-4">
        <fieldset>
          <legend className="pb-1.5 text-sm font-medium">Caption languages</legend>
          <div className="flex flex-wrap gap-2">
            {LANGUAGES.map((l) => {
              const on = languages.includes(l.value);
              return (
                <label key={l.value} className={`flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-medium ${
                  on ? "border-forest bg-forest text-white" : "border-stone-300 bg-white text-stone-700"}`}>
                  <input type="checkbox" className="sr-only" checked={on}
                         onChange={() => setLanguages(on ? languages.filter((x) => x !== l.value) : [...languages, l.value])} />
                  {l.label}
                </label>
              );
            })}
          </div>
        </fieldset>
        <Field label="Tone" hint="optional, e.g. warm, family, trusted since years">
          <input className={input} maxLength={500} value={tone} onChange={(e) => setTone(e.target.value)} />
        </Field>
        <Field label="Festivals and seasons" hint="comma separated">
          <input className={input} value={festivals} onChange={(e) => setFestivals(e.target.value)} />
        </Field>
        <Field label="Never say" hint="one per line">
          <textarea className={input} rows={3} value={neverSay} onChange={(e) => setNeverSay(e.target.value)} />
        </Field>
        <Field label="Default hashtags" hint="separate with spaces">
          <input className={input} value={hashtags} onChange={(e) => setHashtags(e.target.value)} />
        </Field>
      </fieldset>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg p-3 text-sm ${msg.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
      {owner
        ? <button type="button" disabled={busy} onClick={save} className="min-h-11 self-start rounded-xl bg-forest px-5 font-semibold text-white disabled:opacity-50">Save</button>
        : <p className="text-sm text-stone-500">Only the owner can change this.</p>}
    </section>
  );
}
