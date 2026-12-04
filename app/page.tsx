import { Suspense, type CSSProperties, type ReactNode } from "react";
import { AreaChart, ColumnChart, PieChart, ShareBar } from "@/components/charts";
import { DateRangeFilter } from "@/components/date-range-filter";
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

/** Stagger index for `.reveal`. */
const order = (i: number) => ({ "--i": i }) as CSSProperties;

const money = (n: number, d = 0) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;

const fmtValue = (v: number, f: { prefix?: string; suffix?: string; decimals?: number }) =>
  `${f.prefix ?? ""}${v.toLocaleString("en-US", {
    minimumFractionDigits: f.decimals ?? 0,
    maximumFractionDigits: f.decimals ?? 0,
  })}${f.suffix ?? ""}`;

// Small typographic status marks instead of coloured pills. Only Pending,
// the status that still needs attention, carries the accent.
const statusMark: Record<OrderStatus, { dot: string; text: string }> = {
  Completed: { dot: "bg-ink-2", text: "text-ink-2" },
  Pending: { dot: "bg-accent", text: "text-ink" },
  Refunded: { dot: "border border-ink-3", text: "text-ink-3" },
};

/** Section with a hairline rule, a serif title and a quiet caption. */
function Section({
  title,
  caption,
  i,
  children,
  className = "",
}: {
  title: string;
  caption?: string;
  i: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`reveal ${className}`} style={order(i)}>
      <div className="h-px bg-ink" />
      <header className="mt-4 mb-6 flex items-baseline justify-between gap-4">
        <h2 className="font-serif text-2xl leading-none">{title}</h2>
        {caption && <span className="label text-right">{caption}</span>}
      </header>
      {children}
    </section>
  );
}

export default function Page({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<p className="label p-8">Loading</p>}>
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
  const daysLabel = `${span} ${span === 1 ? "day" : "days"}`;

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
    },
    {
      label: "Orders",
      value: cur.orders,
      fmt: {},
      change: pct(cur.orders, prev?.orders),
      invert: false,
    },
    {
      label: "Average order value",
      value: cur.orders ? cur.revenue / cur.orders : 0,
      fmt: { prefix: "$", decimals: 2 },
      change: pct(cur.orders ? cur.revenue / cur.orders : 0, prev && prev.orders ? prev.revenue / prev.orders : undefined),
      invert: false,
    },
    {
      label: "Refund rate",
      value: cur.orders ? (cur.refunds / cur.orders) * 100 : 0,
      fmt: { suffix: "%", decimals: 1 },
      change: pct(cur.orders ? cur.refunds / cur.orders : 0, prev && prev.orders ? prev.refunds / prev.orders : undefined),
      invert: true, // lower is better
    },
  ];

  const byCategory = categories
    .map((c) => ({ label: c, value: rows.reduce((s, r) => s + r.byCategory[c], 0) }))
    .sort((a, b) => b.value - a.value);
  const catTotal = byCategory.reduce((s, d) => s + d.value, 0) || 1;

  // Notes beside the lead chart.
  const unitName = unit === "day" ? "day" : unit === "week" ? "week" : "month";
  const peak = revenueSeries.reduce((m, d) => (d.value > m.value ? d : m), revenueSeries[0]);
  const trough = revenueSeries.reduce((m, d) => (d.value < m.value ? d : m), revenueSeries[0]);
  const avg = revenueSeries.length ? cur.revenue / revenueSeries.length : 0;
  const notes = revenueSeries.length
    ? [
        { k: `Best ${unitName}`, v: money(peak.value), c: peak.label, accent: true },
        { k: `Softest ${unitName}`, v: money(trough.value), c: trough.label },
        { k: `Average per ${unitName}`, v: money(avg), c: `Across ${revenueSeries.length} ${unitName}s` },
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

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-16 sm:px-8 lg:px-10">
      {/* ── Masthead ── */}
      <header className="reveal" style={order(0)}>
        <div className="flex items-center justify-between gap-4">
          <p className="label">Sales analytics</p>
          <ThemeToggle />
        </div>
        <div className="mt-4 h-0.5 bg-ink" />
        <div className="flex flex-col gap-4 py-6 md:flex-row md:items-end md:justify-between">
          <h1 className="font-serif text-6xl leading-none tracking-tight sm:text-7xl">
            The <span className="text-accent">Ledger</span>
          </h1>
          <div className="md:text-right">
            <p className="font-serif text-2xl leading-tight">
              {formatDate(from)} – {formatDate(to)}
            </p>
            <p className="label mt-1">
              {daysLabel} · {grain.toLowerCase()} · {hasPrev ? `compared with the previous ${daysLabel}` : "no earlier period"}
            </p>
          </div>
        </div>
        <div className="h-px bg-rule" />
        <div className="py-4">
          <DateRangeFilter from={from} to={to} />
        </div>
      </header>

      {/* Keyed on the range so the entrance replays when it changes. */}
      <div key={`${from}_${to}`} className="mt-8 space-y-12">
        {/* ── Key figures ── */}
        <Section title="Key figures" caption="Totals for the period" i={1}>
          <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-0">
            {kpis.map((k) => {
              const good = k.change === null ? true : k.invert ? k.change < 0 : k.change > 0;
              return (
                <div
                  key={k.label}
                  className="border-rule py-4 lg:border-l lg:px-6 lg:first:border-l-0 lg:first:pl-0 lg:last:pr-0"
                >
                  <p className="text-sm text-ink-2">{k.label}</p>
                  <p className="figure mt-3 text-5xl">{fmtValue(k.value, k.fmt)}</p>
                  {k.change === null ? (
                    <p className="label mt-3">No earlier period</p>
                  ) : (
                    <p className="mt-3 font-mono text-xs tabular-nums">
                      <span className={good ? "text-good" : "text-bad"}>
                        {k.change >= 0 ? "+" : "−"}
                        {Math.abs(k.change).toFixed(1)}%
                      </span>
                      <span className="ml-2 text-ink-3">vs previous {daysLabel}</span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </Section>

        {/* ── Lead chart + notes ── */}
        <Section title={`${grain} revenue`} caption="USD" i={2}>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-9">
              <AreaChart data={revenueSeries} id="rev" prefix="$" label={`${grain} revenue chart`} />
            </div>
            <aside className="lg:col-span-3 lg:border-l lg:border-rule lg:pl-8">
              <dl className="space-y-6">
                {notes.map((n) => (
                  <div key={n.k}>
                    <dt className="text-sm text-ink-2">{n.k}</dt>
                    <dd className={`figure mt-2 text-3xl ${n.accent ? "text-accent" : ""}`}>{n.v}</dd>
                    <dd className="label mt-1">{n.c}</dd>
                  </div>
                ))}
              </dl>
            </aside>
          </div>
        </Section>

        {/* ── Orders (wide) beside two compact breakdowns ── */}
        <div className="grid grid-cols-1 gap-12 md:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          <Section
            title={`${grain} orders`}
            caption={`${cur.orders.toLocaleString("en-US")} total`}
            i={3}
            className="md:col-span-2 lg:col-span-6"
          >
            <ColumnChart data={ordersSeries} label={`${grain} orders chart`} />
          </Section>
          <Section title="Category mix" caption="Share of revenue" i={4} className="lg:col-span-3">
            <ShareBar data={byCategory} />
          </Section>
          <Section
            title="Order status"
            caption={`${ordersInRange.length.toLocaleString("en-US")} orders`}
            i={5}
            className="lg:col-span-3"
          >
            <PieChart data={statusMix} label="Orders by status" unit="orders" />
          </Section>
        </div>

        {/* ── Ledger ── */}
        <Section title="Order ledger" caption={`Latest ${rangeOrders.length} in range`} i={6}>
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
                {rangeOrders.map((o) => {
                  const s = statusMark[o.status];
                  return (
                    <tr key={o.id} className="border-b border-rule transition-colors duration-150 hover:bg-paper-2">
                      <td className="py-3 pr-4 font-mono text-xs text-ink-2">{o.id}</td>
                      <td className="py-3 pr-4 font-mono text-xs whitespace-nowrap text-ink-3">{formatDate(o.date)}</td>
                      <td className="py-3 pr-4">{o.customer}</td>
                      <td className="py-3 pr-4 text-ink-2">{o.product}</td>
                      <td className="py-3 pr-4">
                        <span className={`inline-flex items-center gap-2 ${s.text}`}>
                          <span aria-hidden className={`inline-block h-1.5 w-1.5 rounded-full ${s.dot}`} />
                          {o.status}
                        </span>
                      </td>
                      <td
                        className={`py-3 text-right font-mono tabular-nums ${
                          o.status === "Refunded" ? "text-ink-3 line-through" : ""
                        }`}
                      >
                        {money(o.amount, 2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rangeOrders.length === 0 && <p className="label py-12 text-center">No orders in this range</p>}
          </div>
        </Section>

        <footer className="reveal flex flex-col gap-2 border-t-2 border-ink pt-3 sm:flex-row sm:justify-between" style={order(7)}>
          <p className="label">Figures in USD · Data through {formatDate(DATA_END)}</p>
          <p className="label">
            {hasPrev
              ? `Changes compare with ${formatDate(prevFrom < DATA_START ? DATA_START : prevFrom)} – ${formatDate(prevTo)}`
              : "No earlier period available"}
          </p>
        </footer>
      </div>
    </main>
  );
}
