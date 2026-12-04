import Link from "next/link";
import { DATA_END, DATA_START } from "@/data/dashboard";
import { presets } from "@/lib/range";

const SHORT: Record<string, string> = { "7d": "7D", "30d": "30D", "90d": "90D", ytd: "YTD" };

export function DateRangeFilter({ from, to }: { from: string; to: string }) {
  const custom = !presets.some((p) => p.from === from && p.to === to);
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <nav className="flex items-end gap-6" aria-label="Date range presets">
        <span className="label hidden pb-2 sm:inline">Period</span>
        {presets.map((p) => {
          const active = p.from === from && p.to === to;
          return (
            <Link
              key={p.key}
              href={`/?from=${p.from}&to=${p.to}`}
              aria-current={active ? "true" : undefined}
              title={p.label}
              className={`relative pb-2 font-mono text-[13px] tracking-wider transition-colors ${
                active ? "tab-active text-ink" : "text-ink-3 hover:text-ink"
              }`}
            >
              {SHORT[p.key] ?? p.label}
            </Link>
          );
        })}
        {custom && <span className="tab-active relative pb-2 font-mono text-[13px] tracking-wider text-ink">CUSTOM</span>}
      </nav>

      {/* Plain GET form: submitting updates the URL and the server re-renders. */}
      <form action="/" method="get" className="flex flex-wrap items-end gap-3">
        {[
          { name: "from", label: "From", value: from },
          { name: "to", label: "To", value: to },
        ].map((f, i) => (
          <div key={f.name} className="flex items-end gap-3">
            {i === 1 && <span className="pb-2 text-ink-3" aria-hidden>→</span>}
            <label className="label block">
              {f.label}
              <input
                type="date"
                name={f.name}
                defaultValue={f.value}
                min={DATA_START}
                max={DATA_END}
                required
                className="mt-1 block h-8 border-0 border-b border-ink-3 bg-transparent px-0 font-mono text-[13px] normal-case tracking-normal text-ink transition-colors focus:border-accent focus:outline-none"
              />
            </label>
          </div>
        ))}
        <button
          type="submit"
          className="group h-8 bg-ink px-4 font-mono text-[12px] tracking-wider text-paper transition-colors hover:bg-accent active:translate-y-px"
        >
          APPLY <span className="inline-block transition-transform group-hover:translate-x-0.5">↵</span>
        </button>
      </form>
    </div>
  );
}
