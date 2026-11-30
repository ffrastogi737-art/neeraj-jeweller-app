import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { onLinkClick } from "../route";
import { COMBINED, inWorkspace, type Workspace } from "../lib";
import {
  CHANNEL_LABEL, LANGUAGE_LABEL, NOT_READY, notReady, STATUS_LABEL, type Channel, type Language, type PostStatus,
} from "../content";

type Row = { id: string; business_id: string; channel: Channel; language: Language; caption: string; status: PostStatus; updated_at: string };

const FILTERS: { value: "" | PostStatus; label: string }[] = [
  { value: "", label: "All" },
  { value: "draft", label: "Drafts" },
  { value: "in_review", label: "Waiting for approval" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const BADGE: Record<PostStatus, string> = {
  draft: "bg-stone-100 text-stone-600",
  in_review: "bg-amber-50 text-amber-800",
  approved: "bg-green-50 text-green-800",
  rejected: "bg-red-50 text-red-700",
};

/** All posts of the workspace. `approvals` opens on the posts waiting for the owner. */
export default function Posts({ ws, approvals = false }: { ws: Workspace; approvals?: boolean }) {
  const [status, setStatus] = useState<"" | PostStatus>(approvals ? "in_review" : "");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const shown = inWorkspace(ws);

  useEffect(() => {
    setRows(null);
    setError("");
    let q = supabase.from("content_items").select("id, business_id, channel, language, caption, status, updated_at")
      .in("business_id", shown.map((b) => b.id)).order("updated_at", { ascending: false }).limit(200);
    if (status) q = q.eq("status", status);
    q.then(({ data, error }) => {
      if (error) return setError(notReady(error) ? NOT_READY : "Could not load posts. Please try again.");
      setRows((data ?? []) as Row[]);
    });
  }, [ws.selected, status]); // eslint-disable-line react-hooks/exhaustive-deps

  const nameOf = (id: string) => ws.businesses.find((b) => b.id === id)?.name ?? "";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold text-forest">{approvals ? "Approvals" : "Posts"}</h1>
        <a href="/posts/new" onClick={onLinkClick} className="flex min-h-11 items-center rounded-xl bg-forest px-4 text-sm font-semibold text-white">+ New post</a>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Post status">
        {FILTERS.map((f) => (
          <button key={f.value} role="tab" aria-selected={status === f.value} onClick={() => setStatus(f.value)}
                  className={`min-h-10 shrink-0 rounded-full border px-4 text-sm ${
                    status === f.value ? "border-forest bg-forest text-white" : "border-stone-300 bg-white text-stone-700"}`}>
            {f.label}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">{error}</p>}
      {rows === null && !error && <p>Loading…</p>}
      {rows?.length === 0 && (
        <p className="rounded-xl border border-dashed border-stone-300 bg-white p-4 text-stone-600">
          {status === "in_review" ? "Nothing is waiting for approval." : "No posts here yet."}{" "}
          <a href="/posts/new" onClick={onLinkClick} className="text-forest underline">Write a post</a>
        </p>
      )}

      <ul className="grid gap-3 sm:grid-cols-2">
        {rows?.map((r) => (
          <li key={r.id}>
            <a href={`/posts/${r.id}`} onClick={onLinkClick} className="flex flex-col gap-1.5 rounded-2xl border border-gold/20 bg-white p-3 hover:border-gold/50">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className={`rounded-full px-2 py-0.5 font-medium ${BADGE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                <span className="rounded-full bg-gold-soft/60 px-2 py-0.5 text-forest">{CHANNEL_LABEL[r.channel]}</span>
                <span className="text-stone-500">{LANGUAGE_LABEL[r.language]}</span>
                {ws.selected === COMBINED && <span className="rounded-full bg-forest/10 px-2 py-0.5 text-forest">{nameOf(r.business_id)}</span>}
              </div>
              <p className="line-clamp-2 text-[15px]">{r.caption || <span className="text-stone-400">No caption yet</span>}</p>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
