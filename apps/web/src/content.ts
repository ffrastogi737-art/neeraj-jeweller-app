// App-side mirror of the post rules (supabase/migrations/20261205000000_content.sql).
// The database is the authority; these only give friendly messages before saving.

export type Channel = "instagram" | "facebook" | "google_business";
export type Format = "image" | "carousel" | "reel" | "story" | "text";
export type Language = "en" | "hi" | "hinglish";
export type PostStatus = "draft" | "in_review" | "approved" | "rejected";
export type Decision = "approved" | "changes_requested" | "rejected";

export const MAX_CAPTION = 2200; // Meta: caption up to 2,200 characters
export const MAX_HASHTAGS = 30; // Meta: up to 30 hashtags

export const CHANNELS: { value: Channel; label: string }[] = [
  { value: "instagram", label: "Instagram" },
  { value: "facebook", label: "Facebook" },
  { value: "google_business", label: "Google Business" },
];
export const LANGUAGES: { value: Language; label: string }[] = [
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi" },
  { value: "hinglish", label: "Hinglish" },
];
const FORMAT_LABEL: Record<Format, string> = { image: "Photo", carousel: "Carousel", reel: "Reel", story: "Story", text: "Text" };

/** Google Business Profile has no reels, stories or carousels. */
export function formatsFor(channel: Channel): { value: Format; label: string }[] {
  const list: Format[] = channel === "google_business" ? ["image", "text"] : ["image", "carousel", "reel", "story"];
  return list.map((value) => ({ value, label: FORMAT_LABEL[value] }));
}

export const STATUS_LABEL: Record<PostStatus, string> = {
  draft: "Draft", in_review: "Waiting for approval", approved: "Approved", rejected: "Rejected",
};
export const CHANNEL_LABEL = Object.fromEntries(CHANNELS.map((c) => [c.value, c.label])) as Record<Channel, string>;
export const LANGUAGE_LABEL = Object.fromEntries(LANGUAGES.map((l) => [l.value, l.label])) as Record<Language, string>;
export const DECISION_LABEL: Record<Decision, string> = { approved: "Approved", changes_requested: "Changes requested", rejected: "Rejected" };

/** "#gold, diwali  #Gold" -> ["#gold", "#diwali"]: one leading #, no spaces, no duplicates (case-insensitive). */
export function parseHashtags(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[\s,]+/)) {
    const word = raw.replace(/^#+/, "");
    if (!word || seen.has(word.toLowerCase())) continue;
    seen.add(word.toLowerCase());
    out.push(`#${word}`);
  }
  return out;
}

export type PostDraft = {
  business_id: string; product_id: string; channel: Channel; format: Format; language: Language; caption: string; hashtags: string;
};

export function validatePost(d: PostDraft, forReview: boolean): string[] {
  const problems: string[] = [];
  if (!d.business_id) problems.push("Choose a business.");
  if (d.caption.length > MAX_CAPTION) problems.push(`Keep the caption under ${MAX_CAPTION.toLocaleString("en-IN")} characters.`);
  if (parseHashtags(d.hashtags).length > MAX_HASHTAGS) problems.push(`Use at most ${MAX_HASHTAGS} hashtags.`);
  if (!formatsFor(d.channel).some((f) => f.value === d.format)) problems.push("Choose a format this channel supports.");
  if (forReview && !d.caption.trim()) problems.push("Write a caption before sending it for approval.");
  return problems;
}

/** The value a <input type="datetime-local"> needs, in the phone's own time zone. */
export function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Group items by their local calendar day, keeping the given order. */
export function groupByDay<T>(items: T[], when: (t: T) => string): { day: string; items: T[] }[] {
  const groups: { day: string; items: T[] }[] = [];
  for (const item of items) {
    const day = new Date(when(item)).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}

/** True when the post tables are not in the live database yet (migration waiting for approval). */
export const notReady = (e: { code?: string } | null) => e?.code === "PGRST205" || e?.code === "42P01";
export const NOT_READY = "Posts start working after the database update that is waiting for the owner's approval.";
