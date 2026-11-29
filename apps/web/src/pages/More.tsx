import { onLinkClick } from "../route";
import { GROUPS, MODULES } from "../modules";
import { supabase } from "../supabase";
import { SoonBadge } from "../components/Shell";

export default function More() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold text-forest">All modules</h1>
      {GROUPS.map((g) => (
        <section key={g}>
          <h2 className="pb-1 text-xs font-semibold uppercase tracking-wide text-stone-400">{g}</h2>
          <ul className="divide-y divide-stone-100 rounded-2xl border border-gold/20 bg-white">
            {MODULES.filter((m) => m.group === g).map((m) => (
              <li key={m.id}>
                <a href={m.path} onClick={onLinkClick} className="flex items-center justify-between gap-2 px-4 py-3">
                  <span>{m.label}</span>
                  {m.status === "soon" && <SoonBadge />}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <button onClick={() => supabase.auth.signOut()} className="self-start py-2 text-stone-600 underline">Sign out</button>
    </div>
  );
}
