// Dependency-free SVG charts (server components). Colours come from the theme
// tokens in globals.css (ink / accent / rule), so they follow light and dark.
// Animations live in globals.css.

import type { CSSProperties } from "react";

type Datum = { label: string; value: number };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 1.5 ? 1.5 : n <= 2 ? 2 : n <= 3 ? 3 : n <= 5 ? 5 : n <= 7.5 ? 7.5 : 10) * p;
}

const compact = (n: number) =>
  new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);

const Empty = () => <p className="label py-16 text-center">No data in this range</p>;

/**
 * Lead trend chart: an ink line over a hatched area, with the peak marked
 * in the accent colour and a ping on the latest value.
 */
export function AreaChart({ data, id, label, prefix = "" }: { data: Datum[]; id: string; label: string; prefix?: string }) {
  const W = 720, H = 280, P = { t: 28, r: 12, b: 28, l: 44 };
  if (data.length === 0) return <Empty />;
  const max = niceMax(Math.max(...data.map((d) => d.value)));
  const x = (i: number) => (data.length === 1 ? (W + P.l - P.r) / 2 : P.l + (i * (W - P.l - P.r)) / (data.length - 1));
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.value)}`).join(" ");
  const area = `${line} L${x(data.length - 1)},${H - P.b} L${x(0)},${H - P.b} Z`;
  const ticks = [0, 1 / 3, 2 / 3, 1].map((t) => t * max);
  const step = Math.ceil(data.length / 7);
  const peak = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0);
  const last = data.length - 1;
  const peakRight = x(peak) > W - 120; // keep the peak label inside the frame

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label={label}>
      <defs>
        <pattern id={`hatch-${id}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" className="stroke-ink" strokeWidth="1" opacity="0.14" />
        </pattern>
      </defs>
      {ticks.map((t, k) => (
        <g key={t}>
          <line
            x1={P.l}
            x2={W - P.r}
            y1={y(t)}
            y2={y(t)}
            className={k === 0 ? "stroke-ink" : "stroke-rule"}
            strokeDasharray={k === 0 ? undefined : "2 4"}
          />
          <text x={P.l - 10} y={y(t) + 3.5} textAnchor="end" className="fill-ink-3 font-mono text-[10px]">
            {prefix}{compact(t)}
          </text>
        </g>
      ))}
      <path d={area} fill={`url(#hatch-${id})`} className="chart-area" />
      <path
        d={line}
        pathLength={1}
        fill="none"
        strokeWidth={1.75}
        strokeLinejoin="round"
        strokeLinecap="round"
        className="chart-line stroke-ink"
      />
      {data.map((d, i) => (
        <g key={d.label + i}>
          {/* wide invisible hit target for the native tooltip */}
          <rect x={x(i) - 8} y={P.t} width={16} height={H - P.t - P.b} fill="transparent">
            <title>{`${d.label}: ${prefix}${d.value.toLocaleString("en-US")}`}</title>
          </rect>
          {i % step === 0 && (
            <text x={x(i)} y={H - 8} textAnchor="middle" className="fill-ink-3 font-mono text-[10px]">
              {d.label}
            </text>
          )}
        </g>
      ))}

      {/* Peak annotation: a drop line, a ring and an editorial callout. */}
      <g className="chart-fade" pointerEvents="none">
        <line x1={x(peak)} x2={x(peak)} y1={y(data[peak].value)} y2={H - P.b} className="stroke-accent" strokeDasharray="2 3" />
        <circle cx={x(peak)} cy={y(data[peak].value)} r={4} className="fill-paper stroke-accent" strokeWidth={1.75} />
        <text
          x={x(peak) + (peakRight ? -10 : 10)}
          y={y(data[peak].value) - 10}
          textAnchor={peakRight ? "end" : "start"}
          className="fill-accent font-mono text-[10px] tracking-wider"
        >
          PEAK · {prefix}{compact(data[peak].value)}
        </text>
      </g>

      <circle cx={x(last)} cy={y(data[last].value)} r={3} className="chart-ping fill-accent" pointerEvents="none" />
      <circle cx={x(last)} cy={y(data[last].value)} r={3} className="chart-fade fill-ink" pointerEvents="none" />
    </svg>
  );
}

/** Thin ink columns; the tallest is picked out in the accent colour. */
export function ColumnChart({ data, label }: { data: Datum[]; label: string }) {
  const W = 480, H = 220, P = { t: 12, r: 4, b: 26, l: 36 };
  if (data.length === 0) return <Empty />;
  const max = niceMax(Math.max(...data.map((d) => d.value)));
  const slot = (W - P.l - P.r) / data.length;
  const bw = Math.max(2, Math.min(28, slot * 0.62));
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const peak = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0);
  const step = Math.ceil(data.length / 6);
  const avg = data.reduce((s, d) => s + d.value, 0) / data.length;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label={label}>
      {[0, 0.5, 1].map((t) => (
        <g key={t}>
          <line x1={P.l} x2={W - P.r} y1={y(t * max)} y2={y(t * max)} className={t ? "stroke-rule" : "stroke-ink"} strokeDasharray={t ? "2 4" : undefined} />
          <text x={P.l - 8} y={y(t * max) + 3.5} textAnchor="end" className="fill-ink-3 font-mono text-[10px]">
            {compact(t * max)}
          </text>
        </g>
      ))}
      {data.map((d, i) => {
        const cx = P.l + slot * i + slot / 2;
        return (
          <g key={d.label + i}>
            <rect
              x={cx - bw / 2}
              y={y(d.value)}
              width={bw}
              height={H - P.b - y(d.value)}
              className={`col-grow ${i === peak ? "fill-accent" : "fill-ink"}`}
              opacity={i === peak ? 1 : 0.82}
              style={{ "--i": i, "--n": data.length } as CSSProperties}
            >
              <title>{`${d.label}: ${d.value.toLocaleString("en-US")} orders`}</title>
            </rect>
            {i % step === 0 && (
              <text x={cx} y={H - 8} textAnchor="middle" className="fill-ink-3 font-mono text-[10px]">
                {d.label}
              </text>
            )}
          </g>
        );
      })}
      {/* average marker */}
      <g className="chart-fade" pointerEvents="none">
        <line x1={P.l} x2={W - P.r} y1={y(avg)} y2={y(avg)} className="stroke-accent" strokeDasharray="6 3" />
        <text x={W - P.r} y={y(avg) - 5} textAnchor="end" className="fill-accent font-mono text-[10px] tracking-wider">
          AVG {compact(avg)}
        </text>
      </g>
    </svg>
  );
}

/** Tiny inline trend for the key-figure strip. */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const W = 120, H = 28;
  if (values.length < 2) return <div className="h-7" aria-hidden />;
  const min = Math.min(...values), max = Math.max(...values);
  const x = (i: number) => (i * W) / (values.length - 1);
  const y = (v: number) => 3 + (1 - (v - min) / (max - min || 1)) * (H - 6);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-7 w-[120px] overflow-visible" role="img" aria-label={label}>
      <path d={d} pathLength={1} fill="none" strokeWidth={1.25} className="chart-line stroke-ink-2" />
      <circle cx={W} cy={y(values[values.length - 1])} r={2.5} className="chart-fade fill-accent" />
    </svg>
  );
}

/**
 * Category mix: one 100% stacked rule (the leader in accent, the rest in
 * graded ink) above an index-style list with dotted leaders.
 */
export function ShareBar({ data }: { data: Datum[] }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const tone = (i: number) =>
    i === 0 ? "var(--accent)" : `color-mix(in oklab, var(--ink) ${88 - i * 14}%, var(--paper))`;

  return (
    <div>
      <div className="flex h-3 w-full gap-px" role="img" aria-label="Revenue share by category">
        {data.map((d, i) => (
          <div
            key={d.label}
            className="seg-grow h-full"
            style={{ width: `${(d.value / total) * 100}%`, background: tone(i), "--i": i } as CSSProperties}
            title={`${d.label}: ${((d.value / total) * 100).toFixed(1)}%`}
          />
        ))}
      </div>
      <ol className="mt-6 space-y-3" aria-label="Revenue by category">
        {data.map((d, i) => (
          <li key={d.label} className="row-in flex items-baseline text-sm" style={{ "--i": i } as CSSProperties}>
            <span className="mr-3 inline-block h-2 w-2 shrink-0 translate-y-[-1px]" style={{ background: tone(i) }} aria-hidden />
            <span className="font-mono text-[11px] text-ink-3">{String(i + 1).padStart(2, "0")}</span>
            <span className="ml-3">{d.label}</span>
            <span className="leader" aria-hidden />
            <span className="font-mono text-[13px] tabular-nums">${d.value.toLocaleString("en-US")}</span>
            <span className="ml-3 w-10 text-right font-mono text-[11px] text-ink-3">{((d.value / total) * 100).toFixed(0)}%</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
