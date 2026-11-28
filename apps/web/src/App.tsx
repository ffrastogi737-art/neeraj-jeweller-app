import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { isConfigured, supabase } from "./supabase";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    if (!isConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!isConfigured)
    return <p className="p-4">App is not configured: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are missing.</p>;
  if (session === undefined) return <p className="p-4">Loading…</p>;
  return session ? <Dashboard /> : <Login />;
}
