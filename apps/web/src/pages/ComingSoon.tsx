import { moduleById } from "../modules";
import { SoonBadge } from "../components/Shell";

export default function ComingSoon({ id }: { id: string }) {
  const m = moduleById(id);
  if (!m) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-semibold text-forest">{m.label}</h1>
        <SoonBadge />
      </div>
      <p className="text-stone-700">{m.summary}</p>
      <p className="rounded-lg bg-stone-100 p-3 text-sm text-stone-600">
        This module is not active yet. Nothing here runs, generates or publishes anything.
      </p>
    </div>
  );
}
