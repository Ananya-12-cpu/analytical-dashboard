import { Suspense, type CSSProperties, type ReactNode } from "react";
import { AreaChart, ColumnChart, PieChart, ShareBar, Sparkline } from "@/components/charts";
import { DateRangeFilter } from "@/components/date-range-filter";
import { CountUp } from "@/components/motion";
import { ThemeToggle } from "@/components/theme-toggle";
import { categories, DATA_END, DATA_START, orders, type OrderStatus } from "@/data/dashboard";
import {
  addDays,
  bucket,
  bucketLabel,
  daysBetween,
  formatDate,
  resolveRange,
  sliceRange,
  totals,
} from "@/lib/range";

/** Stagger index for `.reveal` and friends. */
const order = (i: number) => ({ "--i": i }) as CSSProperties;

const money = (n: number, d = 0) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;

// Typographic status marks instead of coloured pills.
const statusMark: Record<OrderStatus, { glyph: ReactNode; className: string }> = {
  Completed: { glyph: <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" />, className: "text-ink-2" },
  Pending: { glyph: <span className="pulse-dot" />, className: "text-accent" },
  Refunded: { glyph: <span className="inline-block h-1.5 w-1.5 rounded-full border border-current" />, className: "text-ink-3" },
};

/** Numbered section with a hairline rule, a serif title and a mono caption. */
function Section({
  no,
  title,
  caption,
  i,
  children,
  className = "",
}: {
  no: string;
  title: string;
  caption?: string;
  i: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`reveal ${className}`} style={order(i)}>
      <div className="rule-draw h-px bg-ink" style={order(i)} />
      <header className="mt-3 mb-6 flex items-baseline justify-between gap-4">
        <h2 className="flex items-baseline gap-3">
          <span className="font-mono text-[11px] tracking-wider text-accent">§{no}</span>
          <span className="font-serif text-2xl leading-none">{title}</span>
        </h2>
        {caption && <span className="label text-right">{caption}</span>}
      </header>
      {children}
    </section>
  );
}

export default function Page({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<p className="label p-8">Setting type…</p>}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const sp = await searchParams;
  const { from, to } = resolveRange(sp.from, sp.to);

  const span = daysBetween(from, to);
  const rows = sliceRange(from, to);
  const cur = totals(rows);

  // Previous period of equal length, immediately before `from` (only if data exists).
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(from, -span);
  const hasPrev = prevTo >= DATA_START;
  const prev = hasPrev ? totals(sliceRange(prevFrom < DATA_START ? DATA_START : prevFrom, prevTo)) : null;

  const pct = (c: number, p?: number) => (p ? ((c - p) / p) * 100 : null);

  const { unit, points } = bucket(rows, span);
  const grain = unit === "day" ? "Daily" : unit === "week" ? "Weekly" : "Monthly";
  const series = (f: (p: (typeof points)[number]) => number) =>
    points.map((p) => ({ label: bucketLabel(p.label, unit), value: f(p) }));
  const revenueSeries = series((p) => p.revenue);
  const ordersSeries = series((p) => p.orders);

  const kpis = [
    {
      label: "Revenue",
      value: Math.round(cur.revenue),
      fmt: { prefix: "$" },
      change: pct(cur.revenue, prev?.revenue),
      invert: false,
      spark: points.map((p) => p.revenue),
    },
    {
      label: "Orders",
      value: cur.orders,
      fmt: {},
      change: pct(cur.orders, prev?.orders),
      invert: false,
      spark: points.map((p) => p.orders),
    },
    {
      label: "Avg. order value",
      value: cur.orders ? cur.revenue / cur.orders : 0,
      fmt: { prefix: "$", decimals: 2 },
      change: pct(cur.orders ? cur.revenue / cur.orders : 0, prev && prev.orders ? prev.revenue / prev.orders : undefined),
      invert: false,
      spark: points.map((p) => (p.orders ? p.revenue / p.orders : 0)),
    },
    {
      label: "Refund rate",
      value: cur.orders ? (cur.refunds / cur.orders) * 100 : 0,
      fmt: { suffix: "%", decimals: 1 },
      change: pct(cur.orders ? cur.refunds / cur.orders : 0, prev && prev.orders ? prev.refunds / prev.orders : undefined),
      invert: true, // lower is better
      spark: points.map((p) => (p.orders ? p.refunds / p.orders : 0)),
    },
  ];

  const byCategory = categories
    .map((c) => ({ label: c, value: rows.reduce((s, r) => s + r.byCategory[c], 0) }))
    .sort((a, b) => b.value - a.value);
  const catTotal = byCategory.reduce((s, d) => s + d.value, 0) || 1;

  // Editor's notes beside the lead chart.
  const unitName = unit === "day" ? "day" : unit === "week" ? "week" : "month";
  const peak = revenueSeries.reduce((m, d) => (d.value > m.value ? d : m), revenueSeries[0]);
  const trough = revenueSeries.reduce((m, d) => (d.value < m.value ? d : m), revenueSeries[0]);
  const avg = revenueSeries.length ? cur.revenue / revenueSeries.length : 0;
  const notes = revenueSeries.length
    ? [
        { k: `Best ${unitName}`, v: money(peak.value), c: peak.label, accent: true },
        { k: `Softest ${unitName}`, v: money(trough.value), c: trough.label },
        { k: `Average per ${unitName}`, v: money(avg), c: `across ${revenueSeries.length} ${unitName}s` },
        {
          k: "Leading category",
          v: byCategory[0].label,
          c: `${((byCategory[0].value / catTotal) * 100).toFixed(0)}% of revenue`,
        },
      ]
    : [];

  const ordersInRange = orders.filter((o) => o.date >= from && o.date <= to);
  const rangeOrders = ordersInRange.slice(0, 10);

  // Status split of every order in the range (same filter as the ledger), for the pie.
  const statusTone: Record<OrderStatus, string> = {
    Completed: "var(--ink)",
    Pending: "var(--accent)",
    Refunded: "var(--ink-3)",
  };
  const statusMix = (Object.keys(statusTone) as OrderStatus[]).map((s) => ({
    label: s,
    value: ordersInRange.filter((o) => o.status === s).length,
    tone: statusTone[s],
  }));
  const dayOfYear = daysBetween(`${to.slice(0, 4)}-01-01`, to);

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 pt-6 pb-16 sm:px-10">
      {/* ── Masthead ── */}
      <header className="reveal" style={order(0)}>
        <div className="flex items-center justify-between gap-4">
          <p className="label">
            Sales Analytics <span className="mx-2 text-rule">/</span> Edition No. {dayOfYear}
          </p>
          <ThemeToggle />
        </div>
        <div className="rule-draw mt-4 h-[3px] bg-ink" />
        <div className="flex flex-col gap-4 py-6 md:flex-row md:items-end md:justify-between">
          <h1 className="font-serif text-6xl leading-[0.9] tracking-tight sm:text-7xl">
            The <em className="text-accent">Ledger</em>
          </h1>
          <div className="md:text-right">
            <p className="font-serif text-2xl italic leading-tight">
              {formatDate(from)} — {formatDate(to)}
            </p>
            <p className="label mt-1">
              {span} {span === 1 ? "day" : "days"} · {grain.toLowerCase()} resolution ·{" "}
              {hasPrev ? `vs. prior ${span} days` : "no prior period"}
            </p>
          </div>
        </div>
        <div className="h-px bg-rule" />
        <div className="py-4">
          <DateRangeFilter from={from} to={to} />
        </div>
      </header>

      {/* Keyed on the range so the entrance animations replay when it changes. */}
      <div key={`${from}_${to}`} className="mt-6 space-y-14">
        {/* ── Key figures ── */}
        <Section no="01" title="Key figures" caption="Totals for the period" i={1}>
          <div className="grid grid-cols-1 gap-x-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-0">
            {kpis.map((k, i) => {
              const good = k.change === null ? true : k.invert ? k.change < 0 : k.change > 0;
              return (
                <div
                  key={k.label}
                  className="reveal border-rule py-4 lg:border-l lg:px-6 lg:first:border-l-0 lg:first:pl-0 lg:last:pr-0"
                  style={order(i + 2)}
                >
                  <p className="label">
                    <span className="text-ink-2">{String(i + 1).padStart(2, "0")}</span> — {k.label}
                  </p>
                  <p className="figure mt-4 text-5xl">
                    <CountUp value={k.value} {...k.fmt} delay={150 + i * 80} />
                  </p>
                  <div className="mt-4 flex items-end justify-between gap-3">
                    {k.change === null ? (
                      <p className="font-mono text-[11px] text-ink-3">— no comparison</p>
                    ) : (
                      <p className={`font-mono text-[12px] tabular-nums ${good ? "text-good" : "text-accent"}`}>
                        {k.change >= 0 ? "↗ +" : "↘ −"}
                        {Math.abs(k.change).toFixed(1)}%
                        <span className="ml-1.5 text-ink-3">vs prior</span>
                      </p>
                    )}
                    <Sparkline values={k.spark} label={`${k.label} trend`} />
                  </div>
                </div>
              );
            })}
          </div>
        </Section>

        {/* ── Lead chart + notes ── */}
        <Section no="02" title={`${grain} revenue`} caption="USD · hover for values" i={3}>
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-9">
              <AreaChart data={revenueSeries} id="rev" prefix="$" label={`${grain} revenue chart`} />
            </div>
            <aside className="lg:col-span-3 lg:border-l lg:border-rule lg:pl-8">
              <p className="label mb-4">Notes</p>
              <dl className="space-y-5">
                {notes.map((n, i) => (
                  <div key={n.k} className="row-in" style={order(i + 2)}>
                    <dt className="text-[13px] text-ink-2">{n.k}</dt>
                    <dd className={`figure mt-1 text-[28px] ${n.accent ? "text-accent" : ""}`}>{n.v}</dd>
                    <dd className="mt-1 font-mono text-[11px] text-ink-3">{n.c}</dd>
                  </div>
                ))}
              </dl>
            </aside>
          </div>
        </Section>

        <div className="grid grid-cols-1 gap-14 md:grid-cols-2 lg:grid-cols-3 lg:gap-12">
          <Section no="03" title={`${grain} orders`} caption={`${cur.orders.toLocaleString("en-US")} total`} i={4}>
            <ColumnChart data={ordersSeries} label={`${grain} orders chart`} />
          </Section>
          <Section no="04" title="Category mix" caption="Share of revenue" i={5}>
            <ShareBar data={byCategory} />
          </Section>
          <Section no="05" title="Order status" caption={`${ordersInRange.length.toLocaleString("en-US")} orders`} i={6}>
            <PieChart data={statusMix} id="status" label="Orders by status" unit="orders" />
          </Section>
        </div>

        {/* ── Ledger ── */}
        <Section no="06" title="Order ledger" caption={`Latest ${rangeOrders.length} in range`} i={7}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-ink">
                  {["Order", "Date", "Customer", "Product", "Status", "Amount"].map((h) => (
                    <th key={h} className={`label pb-2 font-normal ${h === "Amount" ? "text-right" : "pr-4"}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rangeOrders.map((o, i) => {
                  const s = statusMark[o.status];
                  return (
                    <tr
                      key={o.id}
                      className="row-in border-b border-rule transition-colors hover:bg-paper-2"
                      style={order(i)}
                    >
                      <td className="py-3 pr-4 font-mono text-[12px] text-ink-2">{o.id}</td>
                      <td className="py-3 pr-4 font-mono text-[12px] whitespace-nowrap text-ink-3">
                        {formatDate(o.date)}
                      </td>
                      <td className="py-3 pr-4">{o.customer}</td>
                      <td className="py-3 pr-4 text-ink-2">{o.product}</td>
                      <td className="py-3 pr-4">
                        <span className={`inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider ${s.className}`}>
                          <span aria-hidden className="inline-flex">{s.glyph}</span>
                          {o.status}
                        </span>
                      </td>
                      <td
                        className={`py-3 text-right font-mono text-[13px] tabular-nums ${
                          o.status === "Refunded" ? "text-ink-3 line-through decoration-accent" : ""
                        }`}
                      >
                        {money(o.amount, 2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rangeOrders.length === 0 && <p className="label py-10 text-center">No orders in this range</p>}
          </div>
        </Section>

        <footer className="reveal flex flex-col gap-2 border-t-[3px] border-ink pt-3 sm:flex-row sm:justify-between" style={order(8)}>
          <p className="label">Figures in USD · Data through {formatDate(DATA_END)}</p>
          <p className="label">
            {hasPrev ? `Changes compare with ${formatDate(prevFrom < DATA_START ? DATA_START : prevFrom)} — ${formatDate(prevTo)}` : "No earlier period available"}
          </p>
        </footer>
      </div>
    </main>
  );
}
