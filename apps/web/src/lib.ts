export type Business = { id: string; slug: string; name: string; type: "gold_silver" | "artificial" };
export type Selection = string; // a business id, or COMBINED

export const COMBINED = "combined";
export const RESEND_SECONDS = 60;

/** Keep the remembered choice only if it is still one the user may see. */
export function pickSelection(stored: string | null, businesses: Business[]): Selection | null {
  if (businesses.length === 0) return null;
  if (stored === COMBINED && businesses.length > 1) return COMBINED;
  if (stored && businesses.some((b) => b.id === stored)) return stored;
  return businesses.length > 1 ? COMBINED : businesses[0].id;
}

export function secondsUntilResend(lastSentAt: number | null, now: number): number {
  if (lastSentAt === null) return 0;
  return Math.max(0, RESEND_SECONDS - Math.floor((now - lastSentAt) / 1000));
}

export function friendlyAuthError(err: { status?: number; code?: string; message?: string }): string {
  if (err.status === 429 || err.code === "over_email_send_rate_limit")
    return "Too many code requests. Please wait up to an hour and try again.";
  if (err.code === "otp_disabled" || err.code === "signup_disabled" || err.code === "user_not_found")
    return "This email cannot sign in to this app.";
  if (err.code === "otp_expired" || err.code === "invalid_credentials")
    return "That code is wrong or has expired. Request a new code.";
  return err.message || "Something went wrong. Please try again.";
}

export const STORAGE_KEY = "selected-business";

export function readStored(): string | null {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

export function writeStored(value: string): void {
  try { localStorage.setItem(STORAGE_KEY, value); } catch { /* private mode: not remembered */ }
}
