import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import BusinessSwitcher from "../components/BusinessSwitcher";
import { COMBINED, pickSelection, readStored, writeStored, type Business, type Selection } from "../lib";

const CARDS = [
  { title: "Products", phase: 3 },
  { title: "Upcoming posts", phase: 6 },
  { title: "Awaiting approval", phase: 4 },
];

export default function Dashboard() {
  const [businesses, setBusinesses] = useState<Business[] | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    // Database rules return only businesses this user belongs to.
    supabase.from("businesses").select("id, slug, name, type").order("name").then(({ data, error }) => {
      if (error) return setError("Could not load businesses. Please try again.");
      const list = (data ?? []) as Business[];
      setBusinesses(list);
      setSelected(pickSelection(readStored(), list));
    });
  }, []);

  function choose(v: Selection) {
    setSelected(v);
    writeStored(v);
  }

  const heading = selected === COMBINED ? "All businesses" : businesses?.find((b) => b.id === selected)?.name;

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 px-4 py-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-maroon">Jewellers Dashboard</h1>
        <button onClick={() => supabase.auth.signOut()} className="rounded-lg px-3 py-2 text-sm text-stone-600 underline">
          Sign out
        </button>
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
      {businesses === null && !error && <p>Loading…</p>}
      {businesses?.length === 0 && <p>Your account is not linked to any business yet.</p>}

      {businesses && selected && (
        <>
          <BusinessSwitcher businesses={businesses} value={selected} onChange={choose} />
          <h2 className="text-lg font-semibold">{heading}</h2>
          <section className="grid gap-3 sm:grid-cols-3">
            {CARDS.map((c) => (
              <div key={c.title} className="rounded-xl border border-stone-200 bg-white p-4">
                <h3 className="font-semibold">{c.title}</h3>
                <p className="mt-1 text-sm text-stone-500">Coming in Phase {c.phase}</p>
              </div>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
