export type BusinessType = "gold_silver" | "artificial";
export type Business = { id: string; slug: string; name: string; type: BusinessType; role?: "owner" | "staff" };
export type Selection = string; // a business id, or COMBINED

export const COMBINED = "combined";

/** The workspace the whole app is looking at: one business or Combined. */
export type Workspace = { businesses: Business[]; selected: Selection; choose: (v: Selection) => void };

export const inWorkspace = (ws: Workspace) => (ws.selected === COMBINED ? ws.businesses : ws.businesses.filter((b) => b.id === ws.selected));
export const RESEND_SECONDS = 60;

/** Keep the remembered choice only if it is still one the user may see. */
export function pickSelection(stored: string | null, businesses: Business[]): Selection | null {
  if (businesses.length === 0) return null;
  if (stored === COMBINED && businesses.length > 1) return COMBINED;
  if (stored && businesses.some((b) => b.id === stored)) return stored;
  return businesses[0].id; // first open: one business (as in the design); Combined view is one tap away
}

export function secondsUntilResend(lastSentAt: number | null, now: number): number {
  if (lastSentAt === null) return 0;
  return Math.max(0, RESEND_SECONDS - Math.floor((now - lastSentAt) / 1000));
}

export function friendlyAuthError(err: { status?: number; code?: string; message?: string }): string {
  if (err.status === 429 || err.code === "over_email_send_rate_limit")
    return "Too many login link requests. Please wait up to an hour and try again.";
  if (err.code === "otp_disabled" || err.code === "signup_disabled" || err.code === "user_not_found")
    return "This email cannot sign in to this app.";
  if (err.code === "otp_expired")
    return LINK_EXPIRED;
  return err.message || "Something went wrong. Please try again.";
}

const LINK_EXPIRED = "This login link has expired or was already used. Request a new link.";

/**
 * Supabase reports a failed login link in the address (#error=…&error_code=…, or ?error=…).
 * Returns a fixed message, never the address's own description text: anyone can craft
 * a link with their own wording in it.
 */
export function linkErrorFromUrl(href: string): string | null {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const code = hash.get("error_code") ?? url.searchParams.get("error_code");
  if (!code && !hash.get("error") && !url.searchParams.get("error")) return null;
  return code === "otp_expired" ? LINK_EXPIRED : "This login link could not be used. Request a new link.";
}

export const STORAGE_KEY = "selected-business";

export function readStored(): string | null {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

export function writeStored(value: string): void {
  try { localStorage.setItem(STORAGE_KEY, value); } catch { /* private mode: not remembered */ }
}
