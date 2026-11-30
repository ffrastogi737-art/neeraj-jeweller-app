import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { isConfigured, supabase } from "./supabase";
import { usePath } from "./route";
import { pickSelection, readStored, writeStored, type Business, type Selection, type Workspace } from "./lib";
import { moduleById } from "./modules";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Catalogue from "./pages/Catalogue";
import ProductForm from "./pages/ProductForm";
import Categories from "./pages/Categories";
import Memory from "./pages/Memory";
import More from "./pages/More";
import ComingSoon from "./pages/ComingSoon";
import Posts from "./pages/Posts";
import PostForm from "./pages/PostForm";
import Calendar from "./pages/Calendar";
import BrandProfile from "./pages/BrandProfile";
import Shell from "./components/Shell";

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
  return session ? <SignedIn /> : <Login />;
}

function SignedIn() {
  const path = usePath();
  const [businesses, setBusinesses] = useState<Business[] | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    // Database rules return only this user's businesses and memberships.
    Promise.all([
      supabase.from("businesses").select("id, slug, name, type").order("name"),
      supabase.from("user_business").select("business_id, role"),
    ]).then(([b, m]) => {
      if (b.error || m.error) return setError("Could not load businesses. Please try again.");
      const roles = new Map((m.data ?? []).map((r) => [r.business_id as string, r.role as Business["role"]]));
      const list = ((b.data ?? []) as Business[]).map((x) => ({ ...x, role: roles.get(x.id) }));
      setBusinesses(list);
      setSelected(pickSelection(readStored(), list));
    });
  }, []);

  if (error) return <p role="alert" className="m-4 rounded-lg bg-red-50 p-3 text-red-800">{error}</p>;
  if (!businesses) return <p className="p-4">Loading…</p>;
  if (!businesses.length || !selected)
    return (
      <div className="p-4">
        <p>Your account is not linked to any business yet.</p>
        <button onClick={() => supabase.auth.signOut()} className="mt-3 text-stone-600 underline">Sign out</button>
      </div>
    );

  const ws: Workspace = { businesses, selected, choose: (v) => { setSelected(v); writeStored(v); } };
  return <Shell ws={ws} path={path}>{page(path, ws)}</Shell>;
}

function page(path: string, ws: Workspace) {
  if (path === "/") return <Dashboard ws={ws} />;
  if (path === "/products") return <Catalogue ws={ws} />;
  if (path === "/products/new") return <ProductForm ws={ws} productId={null} />;
  const product = path.match(/^\/products\/([0-9a-f-]{36})$/);
  if (product) return <ProductForm key={product[1]} ws={ws} productId={product[1]} />;
  if (path === "/categories") return <Categories ws={ws} />;
  if (path === "/memory") return <Memory ws={ws} />;
  if (path === "/posts") return <Posts ws={ws} />;
  if (path === "/approvals") return <Posts key="approvals" ws={ws} approvals />;
  if (path === "/posts/new") return <PostForm ws={ws} postId={null} />;
  const post = path.match(/^\/posts\/([0-9a-f-]{36})$/);
  if (post) return <PostForm key={post[1]} ws={ws} postId={post[1]} />;
  if (path === "/calendar") return <Calendar ws={ws} />;
  if (path === "/brand") return <BrandProfile ws={ws} />;
  if (path === "/more") return <More />;
  const mod = path.match(/^\/m\/([a-z-]+)$/);
  if (mod && moduleById(mod[1])?.status === "soon") return <ComingSoon id={mod[1]} />;
  return <p className="text-stone-600">Page not found. <a href="/" className="text-forest underline">Go to the dashboard</a></p>;
}
