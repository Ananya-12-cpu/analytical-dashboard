# UI Guide — The Ledger

How the dashboard UI is put together, where each piece on screen comes from, and how to change or debug the styling and animation.

> **Stack:** Next.js 16 (App Router) · React 19 · Tailwind CSS v4 · plain SVG charts (no chart library) · CSS keyframes for almost all motion.
> Run `npm run dev` and open <http://localhost:3000>. Edits hot-reload.

---

## 1. Big picture

```
URL  /?from=YYYY-MM-DD&to=YYYY-MM-DD
 │
 ▼
app/layout.tsx  ── fonts, <html data-theme>, pre-paint theme script, globals.css
 │
 ▼
app/page.tsx  (Server Component)
 │   resolveRange() → sliceRange() → totals() / bucket()      ← lib/range.ts
 │   reads static data                                         ← data/dashboard.ts
 ▼
Renders the whole page as HTML on the server:
 ├─ ThemeToggle        (client)  components/theme-toggle.tsx
 ├─ DateRangeFilter    (server)  components/date-range-filter.tsx
 ├─ CountUp            (client)  components/motion.tsx
 └─ AreaChart / ColumnChart / Sparkline / ShareBar (server)  components/charts.tsx

Styling + motion: app/globals.css (design tokens, helper classes, all @keyframes)
```

Key ideas:

- **The URL is the state.** The date range lives only in `?from=&to=`. Preset tabs are `<Link>`s and the custom range is a plain GET `<form>`; both change the URL and the server renders the page again. There is no client-side state store.
- **Almost everything is a Server Component.** Only `ThemeToggle` and `CountUp` have `"use client"`. Charts are pure functions that return SVG.
- **Motion is CSS.** Entrance animations are CSS classes (`.reveal`, `.rule-draw`, `.chart-line`, …) defined in `globals.css`. The only JS-driven motion is the number count-up (`CountUp`) and the circular theme-switch reveal (`ThemeToggle`).
- **Colours are tokens.** Components never hard-code colours; they use `ink`, `paper`, `accent`, etc., which map to CSS variables that change per theme.

---

## 2. Screen → code map

Top to bottom, what you see and where it lives. All in [app/page.tsx](app/page.tsx) unless noted.

| On screen | Code | Notes |
|---|---|---|
| Eyebrow "Sales Analytics / Edition No. N" + theme buttons | `page.tsx` masthead `<header>` (~L157) | Edition no. = day of year of the `to` date |
| Light / Dark / System buttons | [components/theme-toggle.tsx](components/theme-toggle.tsx) | Client component, circular reveal |
| Thick 3px rule under the eyebrow | `<div className="rule-draw … h-[3px] bg-ink">` | Draws in from the left |
| "The *Ledger*" title + date range text | masthead, ~L166–177 | `font-serif`; "Ledger" in `text-accent` |
| 7D / 30D / 90D / YTD tabs, From/To inputs, APPLY | [components/date-range-filter.tsx](components/date-range-filter.tsx) | Presets come from `presets` in [lib/range.ts](lib/range.ts) |
| **§01 Key figures** (4 KPI columns) | `kpis` array (~L93) + `<Section no="01">` | Each: label, `CountUp` number, % change, `Sparkline` |
| **§02 Daily/Weekly/Monthly revenue** | `<AreaChart>` in [components/charts.tsx](components/charts.tsx) | Hatched area, line, PEAK callout, pinging last point |
| Notes column beside the chart | `notes` array (~L138) | Best / softest / average / leading category |
| **§03 orders** | `<ColumnChart>` | Tallest column in accent, dashed AVG line |
| **§04 Category mix** | `<ShareBar>` | Stacked bar + ranked list with dotted `.leader` |
| **§05 Order status** | `<PieChart>` fed by `statusMix` | Pie of every order in range by status; wedges sweep in via an SVG mask (`chart-line`) |
| **§06 Order ledger** table | `rangeOrders` + `<table>` (~L253) | First 10 orders in range; status glyphs from `statusMark` |
| Footer | `<footer>` (~L302) | Data end date + comparison period |

### Building blocks inside `page.tsx`

- **`Section`** (~L32): the numbered block used for §01–§05. It renders a hairline rule (`rule-draw`), `§NN`, a serif title and an optional mono caption. Add a new section by wrapping content in `<Section no="06" title="…" caption="…" i={N}>`.
- **`order(i)`** (~L19): returns `{ "--i": i }`. It sets an element's **stagger position** for the entrance animations (see §4).
- **`money()`**: currency formatter for the ledger and notes.
- **`statusMark`**: maps `Completed / Pending / Refunded` to a dot glyph and colour.

### Data and range logic — [lib/range.ts](lib/range.ts) and [data/dashboard.ts](data/dashboard.ts)

| Function | What it does |
|---|---|
| `resolveRange(from, to)` | Validates and clamps the URL params; defaults to the last 30 days |
| `presets` | The 7D/30D/90D/YTD tabs. Add or edit a preset here |
| `sliceRange` / `totals` | Filter the daily rows, then sum them |
| `bucket(rows, span)` | Picks the chart granularity: **≤62 days → daily, ≤200 → weekly, otherwise monthly** |
| `bucketLabel`, `formatDate` | Axis and heading labels |

`data/dashboard.ts` builds the data deterministically (seeded `rand`, no `Math.random`), so server and client output always match. `DATA_START` and `DATA_END` bound every range.

---

## 3. Design system (change the look)

Everything lives in [app/globals.css](app/globals.css).

### 3.1 Colour tokens

```css
:root, [data-theme="light"] { --paper; --paper-2; --ink; --ink-2; --ink-3; --rule; --accent; --good; --grain-opacity }
[data-theme="dark"]          { …same names, dark values… }
```

`@theme inline` exposes each token to Tailwind, so you can write `bg-paper`, `text-ink-2`, `border-rule`, `fill-accent`, `stroke-ink`, and so on.

| Token | Used for |
|---|---|
| `paper` / `paper-2` | Page background / hover and inset surfaces |
| `ink` / `ink-2` / `ink-3` | Primary / secondary / tertiary text, axes |
| `rule` | Hairlines, grid lines, borders |
| `accent` | The single highlight colour (vermilion): peaks, active tab, negative change |
| `good` | Positive change |

**To re-theme:** change the hex values in both theme blocks. You don't need to touch any component.
**To add a colour:** add `--foo` to both theme blocks, then `--color-foo: var(--foo);` inside `@theme inline`. Use it as `text-foo`, `bg-foo`, etc.

### 3.2 Fonts

Set in [app/layout.tsx](app/layout.tsx) via `next/font`: `Instrument_Serif` → `--ff-serif`, `Instrument_Sans` → `--ff-sans`, `Geist_Mono` → `--ff-mono`. Tailwind exposes them as `font-serif`, `font-sans` and `font-mono`. To change a font, swap the import and keep the `variable` name.

### 3.3 Helper classes

| Class | Look |
|---|---|
| `.label` | Small uppercase mono text, used for eyebrows, captions and table headers |
| `.figure` | Serif with tabular numbers, used for big numbers |
| `.leader` | Dotted leader line between a label and a value (category list) |
| `body::before` | Paper-grain noise overlay; strength set by `--grain-opacity` |

### 3.4 Dark mode

- `@custom-variant dark` makes Tailwind's `dark:` follow `[data-theme="dark"]` rather than the OS setting.
- [lib/theme.ts](lib/theme.ts) holds `THEME_SCRIPT`, which runs in `<head>` before first paint to set `data-theme` from `localStorage` (prevents a flash of the wrong theme).
- [components/theme-toggle.tsx](components/theme-toggle.tsx) writes the preference, listens to OS changes in "system" mode, and syncs across tabs through the `storage` event.

---

## 4. Animation map

### 4.1 How staggering works

Most entrance classes compute their delay from a CSS custom property:

```css
animation-delay: calc(var(--i, 0) * 70ms);
```

In JSX, set `--i` with `style={order(n)}` in `page.tsx`, or `style={{ "--i": i } as CSSProperties}` in charts. A higher `--i` starts later. Current top-level order: masthead `0` → §01 `1` → KPI cards `2–5` → §02 `3` → §03 `4` → §04 `5` → §05 `6` → §06 `7` → footer `8`.

**Replay on range change:** the content wrapper has `key={`${from}_${to}`}` (~L186). A new range gives it a new key, so React remounts it and every CSS animation runs again. The masthead sits outside this wrapper, so it does **not** replay. Remove the `key` if you don't want animations to replay.

### 4.2 Catalogue

| Class (globals.css) | Keyframes | Duration · delay | Where it's used |
|---|---|---|---|
| `.reveal` | `reveal` (fade + 10px rise) | 700ms · `--i × 70ms` | Masthead, every `Section`, KPI cards, footer |
| `.rule-draw` | `rule-draw` (scaleX 0→1) | 900ms · `--i × 70ms` | Masthead rule, section rules |
| `.tab-active::after` | `rule-draw` | 500ms | Accent underline under the active range tab |
| `.chart-line` | `draw-line` (stroke-dashoffset) | 1400ms · 250ms | AreaChart line, Sparkline. Needs `pathLength={1}` on the `<path>` |
| `.chart-area` | `wipe-in` (clip-path left→right) | 1400ms · 250ms | AreaChart hatched area |
| `.chart-fade` | `fade` | 600ms · 1200ms | PEAK callout, AVG line, end dots (appear after the line finishes) |
| `.chart-ping` | `ping` (scale + fade, infinite) | 2.4s loop · 1.6s | Pulsing latest point on the revenue chart |
| `.col-grow` | `col-grow` (scaleY from bottom) | 900ms · `300ms + i × 600ms / n` | ColumnChart bars. `--n` = bar count, so the whole sweep always takes ~600ms |
| `.seg-grow` | `rule-draw` | 900ms · `300ms + i × 90ms` | ShareBar segments |
| `.row-in` | `row-in` (fade + 4px rise) | 500ms · `350ms + i × 45ms` | Ledger rows, Notes items, category list |
| `.pulse-dot` | `ping` (infinite) | 1.8s loop | "Pending" status dot |
| `theme-icon-pop` | rotate + scale in | 450ms | Active theme icon (Tailwind arbitrary `animate-[…]` in theme-toggle.tsx) |
| `CountUp` (JS) | `requestAnimationFrame`, easeOutQuart | `duration` 1400ms · `delay` prop | KPI numbers (`delay={150 + i * 80}`) |
| Theme switch (JS) | View Transitions API + `clip-path: circle()` | 700ms | Circle grows from the clicked button. CSS default cross-fade is disabled in globals.css |

Shared easing: `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, defined in `:root`.

### 4.3 Rules that keep it working

- Keyframes only define a `from` state and use `fill-mode: both`. Content is hidden **only** during the animation, so when animations are off it renders in its final state.
- SVG elements that scale (`.col-grow`, `.chart-ping`) need `transform-box: fill-box`, or they scale from the SVG origin instead of themselves.
- `prefers-reduced-motion: reduce` turns off **all** CSS animations and transitions (bottom of globals.css). `CountUp` and the theme switch check the same media query in JS.
- `CountUp` renders the final number on the server, so the value is correct without JS. The count-up only runs on the client.

---

## 5. Recipes — common changes

| I want to… | Do this |
|---|---|
| Make all entrances faster or slower | Change `700ms` in `.reveal` and `900ms` in `.rule-draw`; change `70ms` to tighten or loosen the stagger |
| Change the overall feel (snappier, bouncier) | Edit `--ease-out` in `:root`. Try `cubic-bezier(0.34, 1.56, 0.64, 1)` for a slight overshoot |
| Make charts draw faster | Lower `1400ms` in `.chart-line` / `.chart-area`. Also lower the `.chart-fade` delay (`1200ms`) so labels don't appear late |
| Change the count-up speed | Pass `duration={…}` to `<CountUp>` in `page.tsx`, or change the default in [components/motion.tsx](components/motion.tsx) |
| Stop the infinite pings | Remove `chart-ping` from the circle in `AreaChart`, or the `.pulse-dot::after` animation |
| Animate a new element | Add `className="reveal"` and `style={order(n)}`, or `row-in` for list items |
| Add a new animation | Add `@keyframes my-thing { from { … } }` and `.my-thing { animation: my-thing 600ms var(--ease-out) both; animation-delay: calc(var(--i,0) * 50ms); }` to globals.css, then use the class |
| Disable animation replay on range change | Remove `key={…}` from the wrapper `<div>` in `page.tsx` |
| Change the theme-switch effect | Edit `duration`, `easing` or the `clipPath` frames in `switchTheme()` in theme-toggle.tsx |
| Add a date preset (e.g. 14D) | Add an entry to `presets` in lib/range.ts, and a short label to `SHORT` in date-range-filter.tsx |
| Change when charts switch daily → weekly → monthly | Change the thresholds in `bucket()` in lib/range.ts |
| Resize a chart | Edit `W`, `H` and the padding `P` at the top of the chart function. The SVG scales to its container width |
| Change the colours of the category mix | Edit `tone()` in `ShareBar` |
| Add a KPI | Add an object to `kpis` in `page.tsx`. If the grid needs another column, change `lg:grid-cols-4` |

---

## 6. Debugging UI and animation

### 6.1 Browser DevTools (Chrome or Edge)

1. **Animations panel:** DevTools → `⋮` → *More tools* → **Animations**. Reload the page (or change the range) to record. You can slow playback to 25% or 10%, scrub the timeline, and click a bar to jump to its element. This is the best tool for timing problems.
2. **Reduced motion:** DevTools → *Rendering* → *Emulate CSS media feature `prefers-reduced-motion`* → `reduce`. Check that the page still looks complete.
3. **Dark mode:** click the toggle, or set `data-theme="dark"` on `<html>` in the Elements panel. To test "system": Rendering → *Emulate `prefers-color-scheme`*.
4. **Tokens:** select `<html>` in Elements; all `--paper`, `--ink`, … values appear under Styles and are editable live.
5. **Stagger:** select an element and look for `--i` in its inline style.

### 6.2 Console snippets

Paste these into the browser console:

```js
// Slow every running CSS animation to 10% speed
document.getAnimations().forEach(a => a.playbackRate = 0.1);

// Replay all animations from the start
document.getAnimations().forEach(a => { a.cancel(); a.play(); });

// Freeze everything at 300ms in (to inspect a mid-animation frame)
document.getAnimations().forEach(a => { a.pause(); a.currentTime = 300; });

// Find which elements are animating and with what
document.getAnimations().map(a => [a.animationName, a.effect.target]);
```

`CountUp` uses `requestAnimationFrame`, not CSS, so these snippets don't affect it. To slow it, temporarily pass a large `duration`.

### 6.3 Temporary CSS switches

Add these to the end of `globals.css` while debugging, and remove them afterwards:

```css
/* Pause every CSS animation on its first frame (then inspect / step via the Animations panel) */
*, *::before, *::after { animation-play-state: paused !important; }

/* Or turn all animation off to check the final layout */
* , *::before, *::after { animation: none !important; transition: none !important; }

/* Outline every box to see layout */
* { outline: 1px solid rgb(255 0 0 / .25); }
```

### 6.4 Common problems

| Symptom | Likely cause |
|---|---|
| An element stays invisible | Its animation's `from` hides it and the animation never runs (wrong class name, or `animation` overridden). Check it in the Animations panel |
| Bars grow from the wrong point | Missing `transform-box: fill-box` or the wrong `transform-origin` |
| A line doesn't draw, or draws oddly | The `<path>` is missing `pathLength={1}` (`.chart-line` assumes a dash length of 1) |
| Animations don't replay after changing the range | The `key` was removed from the content wrapper, or the element sits outside it (e.g. the masthead) |
| Hydration warning mentioning `data-theme` or `style` | Expected on `<html>` and already handled by `suppressHydrationWarning`. Elsewhere, look for client-only values (`localStorage`, `Date.now()`, `Math.random()`) used during render |
| Flash of the wrong theme on reload | `THEME_SCRIPT` isn't running before paint. Check it is still in `<head>` in layout.tsx |
| A hook or `onClick` errors in a component | The component is a Server Component. Add `"use client"` at the top, or move the interactive part into a small client component like `CountUp` |
| A new Tailwind colour class does nothing | The token isn't registered in `@theme inline` |
| No animation at all | The OS has "reduce motion" turned on. Check the Rendering emulation |

### 6.5 Before you commit

```bash
npm run lint      # ESLint
npm run build     # type-check + production build
```

> This project uses Next.js 16. APIs may differ from older versions. Check `node_modules/next/dist/docs/` before using a Next.js API you haven't used in this project (see [AGENTS.md](AGENTS.md)).
