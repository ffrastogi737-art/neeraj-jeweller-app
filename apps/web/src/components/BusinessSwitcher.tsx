import { COMBINED, type Business, type Selection } from "../lib";

type Props = { businesses: Business[]; value: Selection; onChange: (v: Selection) => void };

export default function BusinessSwitcher({ businesses, value, onChange }: Props) {
  const options = [
    ...businesses.map((b) => ({ id: b.id, label: b.name })),
    ...(businesses.length > 1 ? [{ id: COMBINED, label: "Combined" }] : []),
  ];
  return (
    <div role="tablist" aria-label="Business" className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={o.id === value} onClick={() => onChange(o.id)}
                className={`rounded-full px-4 py-2 text-sm font-semibold ${
                  o.id === value ? "bg-maroon text-white" : "border border-stone-300 bg-white"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
