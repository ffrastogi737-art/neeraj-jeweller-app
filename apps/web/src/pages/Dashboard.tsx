import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { onLinkClick } from "../route";
import { COMBINED, inWorkspace, type Workspace } from "../lib";
import { MATERIAL_LABEL, type Material } from "../catalogue";
import { signedUrls } from "../photos";
import Icon from "../components/Icon";

type Stats = { active: number; draft: number; archived: number; missing: number; noPhoto: number; photos: number };
type Recent = { id: string; name: string; material: Material; thumb?: string };
type Feature = { id: string; name: string; url: string } | null;

async function loadStats(businessId: string): Promise<Stats> {
  const count = (table: "products" | "product_memory" | "product_images") =>
    supabase.from(table).select("id", { count: "exact", head: true }).eq("business_id", businessId);
  const res = await Promise.all([
    count("products").eq("status", "active"),
    count("products").eq("status", "draft"),
    count("products").eq("status", "archived"),
    count("product_memory").neq("status", "archived").not("missing_information", "eq", "{}"),
    count("product_memory").neq("status", "archived").contains("missing_information", ["photo"]),
    count("product_images"),
  ]);
  if (res.some((r) => r.error)) throw new Error("load");
  const [active, draft, archived, missing, noPhoto, photos] = res.map((r) => r.count ?? 0);
  return { active, draft, archived, missing, noPhoto, photos };
}

async function loadShowcase(ids: string[]): Promise<{ feature: Feature; recent: Recent[] }> {
  const [latestPhoto, recentRows] = await Promise.all([
    supabase.from("product_images").select("product_id, path").in("business_id", ids).order("created_at", { ascending: false }).limit(1),
    supabase.from("products").select("id, name, material").in("business_id", ids).neq("status", "archived")
      .order("updated_at", { ascending: false }).limit(4),
  ]);
  const recent = (recentRows.data ?? []) as Recent[];
  const thumbs = recent.length
    ? (await supabase.from("product_images").select("product_id, thumb_path, sort_order").in("product_id", recent.map((r) => r.id)).order("sort_order")).data ?? []
    : [];
  const firstThumb = new Map<string, string>();
  for (const t of thumbs) if (!firstThumb.has(t.product_id)) firstThumb.set(t.product_id, t.thumb_path);
  const photo = latestPhoto.data?.[0];
  const urls = await signedUrls([...firstThumb.values(), ...(photo ? [photo.path] : [])]);
  let feature: Feature = null;
  if (photo && urls[photo.path]) {
    const p = recent.find((r) => r.id === photo.product_id)
      ?? (await supabase.from("products").select("id, name, material").eq("id", photo.product_id).maybeSingle()).data;
    if (p) feature = { id: p.id, name: p.name, url: urls[photo.path] };
  }
  return { feature, recent: recent.map((r) => ({ ...r, thumb: urls[firstThumb.get(r.id) ?? ""] })) };
}

function greeting(hour = new Date().getHours()) {
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

const card = "rounded-2xl border border-gold/25 bg-[#fffdf9]";

function PlanRow({ icon, text, href, soon }: { icon: string; text: string; href: string; soon?: boolean }) {
  return (
    <li>
      <a href={href} onClick={onLinkClick} className="flex min-h-[3.75rem] items-center gap-3 px-3.5 py-2 hover:bg-gold-soft/25">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f1ece2] text-ink"><Icon name={icon} className="h-[22px] w-[22px]" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] leading-snug">{text}</span>
          {soon && <span className="block text-[11px] text-stone-400">Coming soon</span>}
        </span>
        <Icon name="chevron" className="h-5 w-5 shrink-0 text-stone-400" />
      </a>
    </li>
  );
}

function Action({ icon, label, href, soon }: { icon: string; label: string; href: string; soon?: boolean }) {
  return (
    <a href={href} onClick={onLinkClick} className={`${card} relative flex min-h-[5.5rem] flex-col items-center justify-center gap-1.5 px-1 text-center hover:border-gold/60`}>
      <Icon name={icon} className="h-7 w-7 text-ink" />
      <span className="text-[14px] leading-tight">{label}</span>
      {soon && <span className="absolute right-1.5 top-1.5 rounded-full bg-stone-100 px-1.5 text-[10px] text-stone-500">Soon</span>}
    </a>
  );
}

/** First "Today's plan" row, always from real catalogue data. */
function firstTask(t: Stats): { icon: string; text: string; href: string } {
  const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`;
  if (t.active + t.draft === 0) return { icon: "plus-square", text: "Add your first product", href: "/products/new" };
  if (t.noPhoto) return { icon: "photo", text: `Add photos to ${n(t.noPhoto, "product", "products")}`, href: "/memory" };
  if (t.missing) return { icon: "brain", text: `Complete details for ${n(t.missing, "product", "products")}`, href: "/memory" };
  if (t.draft) return { icon: "doc", text: `Review ${n(t.draft, "draft", "drafts")}`, href: "/products" };
  return { icon: "photo", text: `Review ${n(t.photos, "product photo", "product photos")}`, href: "/products" };
}

export default function Dashboard({ ws }: { ws: Workspace }) {
  const [stats, setStats] = useState<Record<string, Stats> | null>(null);
  const [show, setShow] = useState<{ feature: Feature; recent: Recent[] } | null>(null);
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(0);
  const shown = inWorkspace(ws);

  useEffect(() => {
    setStats(null);
    setShow(null);
    setError("");
    Promise.all(shown.map((b) => loadStats(b.id).then((s) => [b.id, s] as const)))
      .then((pairs) => setStats(Object.fromEntries(pairs)))
      .catch(() => setError("Could not load your catalogue. Please try again."));
    loadShowcase(shown.map((b) => b.id)).then(setShow).catch(() => setShow({ feature: null, recent: [] }));
    setWaiting(0);
    supabase.from("content_items").select("id", { count: "exact", head: true })
      .in("business_id", shown.map((b) => b.id)).eq("status", "in_review")
      .then(({ count }) => setWaiting(count ?? 0)); // posts not live yet: stays 0
  }, [ws.selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = stats && Object.values(stats).reduce(
    (a, s) => ({ active: a.active + s.active, draft: a.draft + s.draft, archived: a.archived + s.archived,
                 missing: a.missing + s.missing, noPhoto: a.noPhoto + s.noPhoto, photos: a.photos + s.photos }),
    { active: 0, draft: 0, archived: 0, missing: 0, noPhoto: 0, photos: 0 });
  const task = total && firstTask(total);

  return (
    <div className="flex flex-col gap-7">
      <div>
        <h1 className="text-[32px] font-semibold leading-tight text-forest">{greeting()}</h1>
        <p className="mt-1 font-serif text-[17px] text-stone-500">
          Your marketing, at a glance.{ws.selected === COMBINED && <span className="text-sm"> · Both businesses</span>}
        </p>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}

      {/* Hero: the latest real product photo from the catalogue — never a generated image. */}
      {show?.feature ? (
        <a href={`/products/${show.feature.id}`} onClick={onLinkClick}
           className="relative block overflow-hidden rounded-[1.25rem] bg-stone-200 shadow-sm">
          <img src={show.feature.url} alt={show.feature.name} className="aspect-[14/5] w-full object-cover" />
          <span className="absolute bottom-4 left-4 rounded-full bg-forest/95 px-4 py-1.5 text-[12px] font-medium uppercase tracking-[0.12em] text-white">
            Today's feature
          </span>
        </a>
      ) : (
        <a href="/products/new" onClick={onLinkClick}
           className="flex aspect-[14/5] flex-col items-center justify-center gap-1 rounded-[1.25rem] border border-dashed border-gold/50 bg-[#fffdf9] text-center">
          <Icon name="photo" className="h-7 w-7 text-gold" />
          <span className="font-serif text-forest">{show ? "Add your first product photo" : "Loading…"}</span>
          {show && <span className="text-xs text-stone-500">Your latest real product photo will feature here.</span>}
        </a>
      )}

      <section aria-labelledby="plan">
        <h2 id="plan" className="pb-3 text-[26px] font-semibold leading-tight text-forest">Today's plan</h2>
        <ul className={`${card} divide-y divide-gold/15 overflow-hidden`}>
          {task ? <PlanRow {...task} /> : <li className="px-4 py-5 text-stone-500">Loading…</li>}
          {waiting
            ? <PlanRow icon="doc" text={`Approve ${waiting} ${waiting === 1 ? "post" : "posts"}`} href="/approvals" />
            : <PlanRow icon="insta" text="Prepare an Instagram post" href="/posts/new" />}
          <PlanRow icon="chart" text="Check this week's performance" href="/m/analytics" soon />
        </ul>
      </section>

      <section aria-labelledby="actions">
        <h2 id="actions" className="pb-3 text-[26px] font-semibold leading-tight text-forest">Quick actions</h2>
        <div className="grid grid-cols-3 gap-2.5">
          <Action icon="plus-square" label="Add product" href="/products/new" />
          <Action icon="edit" label="Create post" href="/posts/new" />
          <Action icon="calendar" label="View calendar" href="/calendar" />
        </div>
      </section>

      <section aria-labelledby="recent">
        <div className="flex items-baseline justify-between pb-3">
          <h2 id="recent" className="text-[26px] font-semibold leading-tight text-forest">Recent products</h2>
          <a href="/products" onClick={onLinkClick} className="flex items-center text-[15px] text-forest">
            View all <Icon name="chevron" className="h-4 w-4" />
          </a>
        </div>
        {show && show.recent.length === 0 && (
          <p className={`${card} px-4 py-5 text-stone-500`}>No products yet.</p>
        )}
        <ul className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {show?.recent.map((r, i) => (
            <li key={r.id} className={i > 1 ? "hidden lg:block" : ""}>
              <a href={`/products/${r.id}`} onClick={onLinkClick} className={`${card} flex items-center gap-3 p-2 hover:border-gold/60`}>
                {r.thumb
                  ? <img src={r.thumb} alt="" className="h-[4.5rem] w-[4.5rem] shrink-0 rounded-xl object-cover sm:h-20 sm:w-24" loading="lazy" />
                  : <div className="flex h-[4.5rem] w-[4.5rem] shrink-0 items-center justify-center rounded-xl bg-gold-soft/50 text-[10px] text-stone-500 sm:h-20 sm:w-24">No photo</div>}
                <span className="min-w-0">
                  <span className="line-clamp-2 font-serif text-[16px] leading-snug text-ink">{r.name}</span>
                  <span className="block text-[11px] text-stone-500">{MATERIAL_LABEL[r.material]}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
