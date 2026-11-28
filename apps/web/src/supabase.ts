import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
// Public anon/publishable key only — database rules restrict what it can see.
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isConfigured = Boolean(url && anonKey);
export const supabase = createClient(url ?? "http://localhost", anonKey ?? "missing");
