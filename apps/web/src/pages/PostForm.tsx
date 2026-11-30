import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../supabase";
import { navigate, onLinkClick } from "../route";
import { COMBINED, type Workspace } from "../lib";
import {
  CHANNELS, DECISION_LABEL, formatsFor, LANGUAGES, MAX_CAPTION, NOT_READY, notReady, parseHashtags, STATUS_LABEL,
  toLocalInput, validatePost, type Decision, type PostDraft, type PostStatus,
} from "../content";
import { Choice, Field } from "./ProductForm";

type Meta = { status: PostStatus; version: number; source: "owner" | "ai" };
type History = { decision: Decision; note: string; decided_at: string };
type Schedule = { id: string; scheduled_for: string; status: string; platform_post_id: string | null };

function dbMessage(e: { code?: string; message?: string }) {
  if (notReady(e)) return NOT_READY;
  if (e.code === "42501") return "Only the owner can do that for this business.";
  if (e.code === "23503") return "That product belongs to a different business or no longer exists.";
  if (e.code === "23505") return "This post is already scheduled.";
  if (e.code === "23514") return e.message?.includes("violates check") ? "This doesn't match the post rules." : (e.message ?? "");
  return "Something went wrong. Please try again.";
}

const blank = (business_id: string): PostDraft =>
  ({ business_id, product_id: "", channel: "instagram", format: "image", language: "hinglish", caption: "", hashtags: "" });

export default function PostForm({ ws, postId }: { ws: Workspace; postId: string | null }) {
  const single = ws.selected === COMBINED ? null : ws.selected;
  const [post, setPost] = useState<PostDraft | null>(postId ? null : blank(single ?? ""));
  const [meta, setMeta] = useState<Meta | null>(null);
  const [history, setHistory] = useState<History[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [products, setProducts] = useState<{ id: string; name: string }[]>([]);
  const [note, setNote] = useState("");
  const [when, setWhen] = useState(() => toLocalInput(new Date(Date.now() + 24 * 3600e3)));
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  const business = ws.businesses.find((b) => b.id === post?.business_id);
  const isOwner = business?.role === "owner";
  const editable = !meta || meta.status === "draft" || meta.status === "in_review";
  const active = schedules.find((s) => ["pending", "queued", "publishing"].includes(s.status));

  async function load(id: string) {
    const [p, h, s] = await Promise.all([
      supabase.from("content_items").select("business_id, product_id, channel, format, language, caption, hashtags, status, version, source")
        .eq("id", id).maybeSingle(),
      supabase.from("approvals").select("decision, note, decided_at").eq("content_id", id).order("seq", { ascending: false }),
      supabase.from("scheduled_posts").select("id, scheduled_for, status, platform_post_id").eq("content_id", id)
        .order("created_at", { ascending: false }).limit(10),
    ]);
    if (p.error || !p.data) return setErrors([p.error ? dbMessage(p.error) : "This post was not found, or it belongs to a business you can't see."]);
    const d = p.data;
    setPost({ business_id: d.business_id, product_id: d.product_id ?? "", channel: d.channel, format: d.format,
              language: d.language, caption: d.caption, hashtags: (d.hashtags ?? []).join(" ") });
    setMeta({ status: d.status, version: d.version, source: d.source });
    setHistory((h.data ?? []) as History[]);
    setSchedules((s.data ?? []) as Schedule[]);
  }

  useEffect(() => { if (postId) load(postId); }, [postId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!postId) setPost((p) => (p ? { ...p, business_id: single ?? "", product_id: "" } : p)); }, [single, postId]);
  useEffect(() => {
    if (!post?.business_id) return setProducts([]);
    supabase.from("products").select("id, name").eq("business_id", post.business_id).neq("status", "archived").order("name").limit(500)
      .then(({ data }) => setProducts((data ?? []) as { id: string; name: string }[]));
  }, [post?.business_id]);

  if (!post) return errors.length ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{errors[0]}</p> : <p>Loading…</p>;
  const set = (patch: Partial<PostDraft>) => setPost({ ...post, ...patch });

  async function run(action: () => PromiseLike<{ error: { code?: string; message?: string } | null }>, done: string) {
    setBusy(true);
    setErrors([]);
    setNotice("");
    const { error } = await action();
    if (!error && postId) await load(postId);
    setBusy(false);
    if (error) {
      setErrors([dbMessage(error)]);
      return false;
    }
    setNotice(done);
    return true;
  }

  async function save(forReview: boolean, e?: FormEvent) {
    e?.preventDefault();
    const problems = validatePost(post!, forReview);
    if (problems.length) return setErrors(problems);
    const row = {
      product_id: post!.product_id || null, channel: post!.channel, format: post!.format, language: post!.language,
      caption: post!.caption, hashtags: parseHashtags(post!.hashtags), ...(forReview ? { status: "in_review" } : {}),
    };
    if (!postId) {
      setBusy(true);
      const { data, error } = await supabase.from("content_items").insert({ business_id: post!.business_id, ...row }).select("id").single();
      setBusy(false);
      if (error || !data) return setErrors([dbMessage(error ?? {})]);
      return navigate(`/posts/${data.id}`, true);
    }
    await run(() => supabase.from("content_items").update(row).eq("id", postId), forReview ? "Sent to the owner for approval." : "Saved.");
  }

  async function decide(decision: Decision) {
    const ok = await run(
      () => supabase.from("approvals").insert({ business_id: post!.business_id, content_id: postId, content_version: meta!.version, decision, note: note.trim() }),
      `${DECISION_LABEL[decision]}.`);
    if (ok) setNote("");
  }

  function schedule() {
    const at = new Date(when);
    if (Number.isNaN(at.getTime()) || at.getTime() < Date.now()) return setErrors(["Choose a time in the future."]);
    run(() => supabase.from("scheduled_posts").insert({ business_id: post!.business_id, content_id: postId, scheduled_for: at.toISOString() }),
      "Scheduled.");
  }

  async function copy() {
    const text = [post!.caption, parseHashtags(post!.hashtags).join(" ")].filter(Boolean).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Caption copied. Paste it in Instagram, Facebook or Google.");
    } catch {
      setErrors(["Could not copy. Select the caption and copy it by hand."]);
    }
  }

  async function remove() {
    if (!confirm("Delete this post permanently?")) return;
    setBusy(true);
    const { data, error } = await supabase.from("content_items").delete().eq("id", postId!).select("id");
    setBusy(false);
    if (error) return setErrors([error.code === "23503" ? "A post that was ever scheduled is kept as a record and cannot be deleted." : dbMessage(error)]);
    if (!data?.length) return setErrors(["Only the owner can delete a post."]);
    navigate("/posts", true);
  }

  const input = "w-full rounded-xl border border-stone-300 bg-white px-3 py-3 text-base focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/20 disabled:bg-stone-50";
  const button = "min-h-11 rounded-xl border border-stone-300 bg-white px-4 disabled:opacity-50";
  const tags = parseHashtags(post.hashtags);

  return (
    <form onSubmit={(e) => save(false, e)} className="flex flex-col gap-5" noValidate>
      <div className="flex items-center justify-between gap-2">
        <a href="/posts" onClick={onLinkClick} className="text-sm text-stone-600 underline">← Posts</a>
        {meta && <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium">{STATUS_LABEL[meta.status]}</span>}
      </div>
      <h1 className="text-2xl font-semibold text-forest">{postId ? "Post" : "New post"}</h1>

      {errors.length > 0 && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{errors.map((e) => <p key={e}>{e}</p>)}</div>}
      {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{notice}</p>}

      {!postId && !single ? (
        <Choice legend="Which business is this for?" name="business" value={post.business_id}
                options={ws.businesses.map((b) => ({ value: b.id, label: b.name }))} onChange={(v) => set({ business_id: v, product_id: "" })} />
      ) : business && (
        <p className="self-start rounded-full bg-gold-soft/60 px-3 py-1 text-sm font-medium text-forest">{business.name}</p>
      )}

      <fieldset disabled={!editable || busy} className="flex flex-col gap-5">
        <Field label="Product" hint="optional, from your catalogue">
          <select className={input} value={post.product_id} onChange={(e) => set({ product_id: e.target.value })}>
            <option value="">No product</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Choice legend="Where" name="channel" value={post.channel} options={CHANNELS}
                onChange={(channel) => set({ channel, format: formatsFor(channel).some((f) => f.value === post.format) ? post.format : "image" })} />
        <Choice legend="Format" name="format" value={post.format} options={formatsFor(post.channel)} onChange={(format) => set({ format })} />
        <Choice legend="Language" name="language" value={post.language} options={LANGUAGES} onChange={(language) => set({ language })} />
        <Field label="Caption" hint={`${post.caption.length.toLocaleString("en-IN")} / ${MAX_CAPTION.toLocaleString("en-IN")}`}>
          <textarea className={input} rows={6} maxLength={MAX_CAPTION} value={post.caption} onChange={(e) => set({ caption: e.target.value })} />
        </Field>
        <p className="-mt-3 text-xs text-stone-500">
          Write only what you know. Never add purity, HUID, weight or price unless it is verified in the product.
          {business?.type === "artificial" && " Never call these pieces real gold or silver."}
        </p>
        <Field label="Hashtags" hint={`${tags.length} / 30, separate with spaces`}>
          <input className={input} value={post.hashtags} onChange={(e) => set({ hashtags: e.target.value })} />
        </Field>
      </fieldset>

      {editable && (
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={busy} className={button}>Save draft</button>
          {meta?.status !== "in_review"
            ? <button type="button" disabled={busy} onClick={() => save(true)} className="min-h-11 rounded-xl bg-forest px-4 font-semibold text-white disabled:opacity-50">Send for approval</button>
            : <button type="button" disabled={busy} onClick={() => run(() => supabase.from("content_items").update({ status: "draft" }).eq("id", postId!), "Moved back to draft.")} className={button}>Back to draft</button>}
        </div>
      )}

      {postId && meta && isOwner && meta.status !== "draft" && (
        <section className="flex flex-col gap-3 rounded-2xl border border-gold/25 bg-[#fffdf9] p-4" aria-labelledby="decide">
          <h2 id="decide" className="text-lg font-semibold text-forest">Your decision</h2>
          <Field label="Note" hint="optional">
            <input className={input} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-3">
            {meta.status === "in_review" && (
              <button type="button" disabled={busy} onClick={() => decide("approved")} className="min-h-11 rounded-xl bg-forest px-4 font-semibold text-white disabled:opacity-50">Approve</button>
            )}
            <button type="button" disabled={busy} onClick={() => decide("changes_requested")} className={button}>Request changes</button>
            {meta.status === "in_review" && (
              <button type="button" disabled={busy} onClick={() => decide("rejected")} className={`${button} text-red-700`}>Reject</button>
            )}
          </div>
        </section>
      )}

      {postId && meta?.status === "approved" && (
        <section className="flex flex-col gap-3 rounded-2xl border border-gold/25 bg-[#fffdf9] p-4" aria-labelledby="sched">
          <h2 id="sched" className="text-lg font-semibold text-forest">Schedule</h2>
          {active ? (
            <>
              <p>Will be posted on <strong>{new Date(active.scheduled_for).toLocaleString("en-IN", { dateStyle: "full", timeStyle: "short" })}</strong></p>
              {isOwner && active.status === "pending" && (
                <button type="button" disabled={busy} className={`${button} self-start`}
                        onClick={() => run(() => supabase.from("scheduled_posts").update({ status: "cancelled" }).eq("id", active.id), "Schedule cancelled.")}>
                  Cancel schedule
                </button>
              )}
            </>
          ) : isOwner ? (
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Date and time">
                <input type="datetime-local" className={input} value={when} min={toLocalInput(new Date())} onChange={(e) => setWhen(e.target.value)} />
              </Field>
              <button type="button" disabled={busy} onClick={schedule} className="min-h-12 rounded-xl bg-forest px-4 font-semibold text-white disabled:opacity-50">Schedule</button>
            </div>
          ) : <p className="text-stone-600">Approved. The owner will schedule it.</p>}
          <p className="text-xs text-stone-500">Automatic publishing is not connected yet. At the scheduled time, copy the caption and post it yourself.</p>
          <button type="button" onClick={copy} className={`${button} self-start`}>Copy caption</button>
        </section>
      )}

      {history.length > 0 && (
        <section aria-labelledby="hist">
          <h2 id="hist" className="pb-2 text-sm font-semibold text-stone-500">History</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {history.map((h) => (
              <li key={h.decided_at + h.decision}>
                <strong>{DECISION_LABEL[h.decision]}</strong> · {new Date(h.decided_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                {h.note && <span className="text-stone-600"> — {h.note}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {postId && isOwner && (
        <button type="button" disabled={busy} onClick={remove} className="self-start py-2 text-sm text-red-700 underline">Delete post</button>
      )}
    </form>
  );
}
