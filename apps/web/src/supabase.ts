import { createClient } from "@supabase/supabase-js";
import { linkErrorFromUrl } from "./lib";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
// Public anon/publishable key only — database rules restrict what it can see.
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isConfigured = Boolean(url && anonKey);

// Read a failed-login-link error before the client starts, then drop it from the address
// so a reload does not show it again. Successful-login tokens are left for the client.
export const linkError = linkErrorFromUrl(window.location.href);
if (linkError) history.replaceState(null, "", window.location.pathname);

export const supabase = createClient(url ?? "http://localhost", anonKey ?? "missing", {
  auth: {
    // Implicit flow: the emailed link works even when the email app opens it in a different
    // browser context than the one that asked for it (PKCE would need the same one).
    flowType: "implicit",
    detectSessionInUrl: true,
  },
});
