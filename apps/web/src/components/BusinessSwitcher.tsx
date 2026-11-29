import { COMBINED, type Business, type Selection } from "../lib";
import Icon from "./Icon";

type Props = { businesses: Business[]; value: Selection; onChange: (v: Selection) => void };

// Reference layout: two large business buttons (crown = real gold/silver, diamond = artificial).
// "Combined view" stays available as a quiet option below, so the Phase 2 combined workspace is kept.
export default function BusinessSwitcher({ businesses, value, onChange }: Props) {
  return (
    <div role="tablist" aria-label="Business" className="flex flex-col items-center gap-1.5">
      <div className="grid w-full grid-cols-2 gap-2.5">
        {businesses.map((b) => {
          const on = b.id === value;
          return (
            <button key={b.id} role="tab" aria-selected={on} aria-label={b.name} onClick={() => onChange(b.id)}
                    className={`flex min-h-12 items-center justify-center gap-2 rounded-full border px-3 font-serif text-[15px] ${
                      on ? "border-forest bg-forest text-white shadow-sm" : "border-gold/40 bg-cream text-ink hover:border-gold"}`}>
              <Icon name={b.type === "gold_silver" ? "crown" : "diamond"} className="h-5 w-5 shrink-0 text-gold" />
              {/* Full names need ~200px; below 640px "Radha Krishna Jewellers" would be cut, so it drops "Jewellers". */}
              <span className="truncate sm:hidden">{b.name.length > 18 ? b.name.replace(/\s+Jewellers$/, "") : b.name}</span>
              <span className="hidden truncate sm:inline">{b.name}</span>
            </button>
          );
        })}
      </div>
      {businesses.length > 1 && (
        <button role="tab" aria-selected={value === COMBINED} onClick={() => onChange(COMBINED)}
                className={`min-h-8 rounded-full px-3 text-xs ${
                  value === COMBINED ? "bg-forest/10 font-semibold text-forest" : "text-stone-500 underline decoration-gold/50 underline-offset-2"}`}>
          Combined view
        </button>
      )}
    </div>
  );
}
