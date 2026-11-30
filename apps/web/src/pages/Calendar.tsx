import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { onLinkClick } from "../route";
import { COMBINED, inWorkspace, type Workspace } from "../lib";
import { CHANNEL_LABEL, groupByDay, NOT_READY, notReady, type Channel } from "../content";

type Row = {
  id: string; business_id: string; content_id: string; scheduled_for: string; status: string;
  content_items: { caption: string; channel: Channel } | null;
};

const STATE: Record<string, string> = {
  pending: "Scheduled", queued: "Publishing soon", publishing: "Publishing", published: "Published", failed: "Failed",
};

/** Upcoming and recent scheduled posts, by day. Cancelled ones are left out. */
export default function Calendar({ ws }: { ws: Workspace }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const shown = inWorkspace(ws);

  useEffect(() => {
    setRows(null);
    setError("");
    supabase.from("scheduled_posts").select("id, business_id, content_id, scheduled_for, status, content_items(caption, channel)")
      .in("business_id", shown.map((b) => b.id)).neq("status", "cancelled")
      .gte("scheduled_for", new Date(Date.now() - 7 * 24 * 3600e3).toISOString())
      .order("scheduled_for").limit(300)
      .then(({ data, error }) => {
        if (error) return setError(notReady(error) ? NOT_READY : "Could not load the calendar. Please try again.");
        setRows((data ?? []) as unknown as Row[]);
      });
  }, [ws.selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const nameOf = (id: string) => ws.businesses.find((b) => b.id === id)?.name ?? "";

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold text-forest">Calendar</h1>
      <p className="text-sm text-stone-600">Approved posts and their times, from last week onwards.</p>
      {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">{error}</p>}
      {rows === null && !error && <p>Loading…</p>}
      {rows?.length === 0 && (
        <p className="rounded-xl border border-dashed border-stone-300 bg-white p-4 text-stone-600">
          Nothing scheduled yet. Approve a post, then choose its time. <a href="/posts" onClick={onLinkClick} className="text-forest underline">Posts</a>
        </p>
      )}
      {rows && groupByDay(rows, (r) => r.scheduled_for).map((g) => (
        <section key={g.day}>
          <h2 className="pb-2 font-serif text-lg text-forest">{g.day}</h2>
          <ul className="flex flex-col gap-2">
            {g.items.map((r) => (
              <li key={r.id}>
                <a href={`/posts/${r.content_id}`} onClick={onLinkClick} className="flex gap-3 rounded-2xl border border-gold/20 bg-white p-3 hover:border-gold/50">
                  <span className="w-14 shrink-0 font-medium text-forest">
                    {new Date(r.scheduled_for).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className="rounded-full bg-gold-soft/60 px-2 py-0.5 text-forest">{r.content_items ? CHANNEL_LABEL[r.content_items.channel] : ""}</span>
                      <span className={`rounded-full px-2 py-0.5 ${r.status === "failed" ? "bg-red-50 text-red-700" : "bg-stone-100 text-stone-600"}`}>{STATE[r.status] ?? r.status}</span>
                      {ws.selected === COMBINED && <span className="rounded-full bg-forest/10 px-2 py-0.5 text-forest">{nameOf(r.business_id)}</span>}
                    </span>
                    <span className="mt-1 line-clamp-2 block text-[15px]">{r.content_items?.caption || "No caption"}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
