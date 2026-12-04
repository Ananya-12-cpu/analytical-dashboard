# UI Guide — The Ledger

How the dashboard UI is put together, where each piece on screen comes from, and how to change or debug the styling and animation.

> **Stack:** Next.js 16 (App Router) · React 19 · Tailwind CSS v4 · plain SVG charts (no chart library) · one CSS entrance animation.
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
 └─ AreaChart / ColumnChart / ShareBar / PieChart (server)  components/charts.tsx

Styling + motion: app/globals.css (design tokens, helper classes, the entrance animation)
```

Key ideas:

- **The URL is the state.** The date range lives only in `?from=&to=`. Preset tabs are `<Link>`s and the custom range is a plain GET `<form>`; both change the URL and the server renders the page again. There is no client-side state store.
- **Almost everything is a Server Component.** Only `ThemeToggle` has `"use client"`. Charts are pure functions that return SVG.
- **Motion is minimal.** One entrance (`.reveal`: fade and 8px rise with a short stagger) plus hover colour changes. The only JS-driven motion is the circular theme-switch reveal (`ThemeToggle`). Charts, numbers and rows render in place.
- **Colours are tokens.** Components never hard-code colours; they use `ink`, `paper`, `accent`, etc., which map to CSS variables that change per theme.
- **One red pencil mark per section.** The vermilion `accent` marks only the figure that matters: the revenue peak and best period, the tallest orders column, the leading category, Pending orders. Everything else is ink, and a negative change uses `bad`, not the accent.

---

## 2. Screen → code map

Top to bottom, what you see and where it lives. All in [app/page.tsx](app/page.tsx) unless noted.

| On screen | Code | Notes |
|---|---|---|
| Eyebrow "Sales analytics" + theme buttons | `page.tsx` masthead `<header>` | |
| Light / Dark / System buttons | [components/theme-toggle.tsx](components/theme-toggle.tsx) | Client component, circular reveal |
| 2px rule under the eyebrow | `<div className="mt-4 h-0.5 bg-ink">` | Matches the 2px footer rule |
| "The Ledger" title + date range text | masthead | `font-serif`, all ink |
| 7 days / 30 days / 90 days / Year to date tabs, From/To inputs, Apply | [components/date-range-filter.tsx](components/date-range-filter.tsx) | Presets come from `presets` in [lib/range.ts](lib/range.ts); tab labels from `SHORT` |
| **Key figures** (4 KPI columns) | `kpis` array + `<Section>` | Each: label, figure, change "vs previous N days" in `good` / `bad` |
| **Daily/Weekly/Monthly revenue** | `<AreaChart>` in [components/charts.tsx](components/charts.tsx) | Hatched area, ink line, "Peak" callout in accent, dot on the latest value |
| Notes column beside the chart | `notes` array | Best (accent) / softest / average / leading category |
| **Orders** (half width) | `<ColumnChart>` | Tallest column in accent, the rest `ink-2`; neutral dashed "Avg" line |
| **Category mix** (quarter width) | `<ShareBar>` | Stacked bar + ranked list with dotted `.leader`; leader in accent |
| **Order status** (quarter width) | `<PieChart>` fed by `statusMix` | Pie of every order in range by status; Pending in accent |
| **Order ledger** table | `rangeOrders` + `<table>` | First 10 orders in range; status dots from `statusMark` |
| Footer | `<footer>` | Data end date + comparison period |

### Building blocks inside `page.tsx`

- **`Section`**: the block used for every section. It renders a hairline rule, a serif title and an optional mono caption. Add a new section by wrapping content in `<Section title="…" caption="…" i={N}>`; pass `className` to set its grid span.
- **`order(i)`**: returns `{ "--i": i }`. It sets an element's **stagger position** for the entrance animation (see §4).
- **`money()`** / **`fmtValue()`**: currency formatter for the ledger and notes / formatter for the KPI figures.
- **`statusMark`**: maps `Completed / Pending / Refunded` to a dot style and text colour.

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
:root, [data-theme="light"] { --paper; --paper-2; --ink; --ink-2; --ink-3; --rule; --accent; --good; --bad }
[data-theme="dark"]          { …same names, dark values… }
```

`@theme inline` exposes each token to Tailwind, so you can write `bg-paper`, `text-ink-2`, `border-rule`, `fill-accent`, `stroke-ink`, and so on.

| Token | Used for |
|---|---|
| `paper` / `paper-2` | Page background / hover and inset surfaces |
| `ink` / `ink-2` / `ink-3` | Primary / secondary / muted text and axes (`ink-3` stays near 4.5:1 on paper) |
| `rule` | Hairlines, grid lines, borders |
| `accent` | The single highlight colour (vermilion): the one figure that matters per section, active tab, focus ring |
| `good` / `bad` | Positive / negative change. `bad` is a muted brick red, kept apart from the accent |

**To re-theme:** change the hex values in both theme blocks. You don't need to touch any component.
**To add a colour:** add `--foo` to both theme blocks, then `--color-foo: var(--foo);` inside `@theme inline`. Use it as `text-foo`, `bg-foo`, etc.

### 3.2 Fonts

Set in [app/layout.tsx](app/layout.tsx) via `next/font`: `Instrument_Serif` → `--ff-serif`, `Instrument_Sans` → `--ff-sans`, `Geist_Mono` → `--ff-mono`. Tailwind exposes them as `font-serif`, `font-sans` and `font-mono`. To change a font, swap the import and keep the `variable` name.

### 3.3 Helper classes

| Class | Look |
|---|---|
| `.label` | Small 12px mono text in sentence case, muted colour, used for eyebrows, captions and table headers |
| `.figure` | Serif with tabular numbers, used for big numbers |
| `.leader` | Dotted leader line between a label and a value (category and status lists) |
| `.tab-active` | Static 2px accent underline under the active range tab |

### 3.4 Dark mode

- `@custom-variant dark` makes Tailwind's `dark:` follow `[data-theme="dark"]` rather than the OS setting.
- [lib/theme.ts](lib/theme.ts) holds `THEME_SCRIPT`, which runs in `<head>` before first paint to set `data-theme` from `localStorage` (prevents a flash of the wrong theme).
- [components/theme-toggle.tsx](components/theme-toggle.tsx) writes the preference, listens to OS changes in "system" mode, and syncs across tabs through the `storage` event.

---

## 4. Animation map

Motion is deliberately small: one entrance on load, hover colour changes, and the theme switch.

### 4.1 The entrance

```css
.reveal {
  animation: reveal 450ms var(--ease-out) both;           /* fade + 8px rise */
  animation-delay: calc(min(var(--i, 0), 6) * 50ms);      /* stagger, capped at 6 steps */
}
```

In JSX, set `--i` with `style={order(n)}` in `page.tsx`. Current order: masthead `0` → Key figures `1` → Revenue `2` → Orders `3` → Category mix `4` → Order status `5` → Ledger `6` → footer `7`.

**Replay on range change:** the content wrapper has `key={`${from}_${to}`}`. A new range gives it a new key, so React remounts it and the entrance runs again. The masthead sits outside this wrapper, so it does **not** replay. Remove the `key` if you don't want that.

### 4.2 Catalogue

| What | How | Timing |
|---|---|---|
| `.reveal` | `reveal` keyframes (fade + 8px rise) | 450ms · `min(--i, 6) × 50ms` |
| Hover on tabs, inputs, rows, theme buttons, Apply | `transition-colors` / `transition-[background-color,transform]` | 150ms |
| Apply button press | `active:scale-[0.98]` | 150ms |
| Theme switch (JS) | View Transitions API + `clip-path: circle()` | 700ms. Circle grows from the clicked button; CSS default cross-fade is disabled in globals.css |

Shared easing: `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, defined in `:root`.

Charts, KPI figures, list rows and status dots are static on purpose: no draw-in, count-up or looping pulse.

### 4.3 Rules that keep it working

- The keyframe only defines a `from` state and uses `fill-mode: both`. Content is hidden **only** during the animation, so when animations are off it renders in its final state.
- `prefers-reduced-motion: reduce` turns off **all** CSS animations and transitions (bottom of globals.css). The theme switch checks the same media query in JS.
- Transition colour, background, border, opacity and transform only. Never animate width, height or position.

---

## 5. Recipes — common changes

| I want to… | Do this |
|---|---|
| Make the entrance faster or slower | Change `450ms` in `.reveal`; change `50ms` to tighten or loosen the stagger |
| Animate a new section | Add `className="reveal"` and `style={order(n)}`, or wrap it in `<Section i={n}>` |
| Disable the replay on range change | Remove `key={…}` from the wrapper `<div>` in `page.tsx` |
| Change the theme-switch effect | Edit `duration`, `easing` or the `clipPath` frames in `switchTheme()` in theme-toggle.tsx |
| Add a date preset (e.g. 14 days) | Add an entry to `presets` in lib/range.ts, and a label to `SHORT` in date-range-filter.tsx |
| Change when charts switch daily → weekly → monthly | Change the thresholds in `bucket()` in lib/range.ts |
| Resize a chart | Edit `W`, `H` and the padding `P` at the top of the chart function. The SVG scales to its container width |
| Change the colours of the category mix | Edit `tone()` in `ShareBar` (the leader keeps the accent) |
| Change the widths of the Orders / Category / Status row | Edit the `lg:col-span-*` classes on those three `<Section>`s (currently 6 / 3 / 3 of 12) |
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

The theme-switch reveal uses the Web Animations API, so these snippets affect it too while it runs.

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
| Animations don't replay after changing the range | The `key` was removed from the content wrapper, or the element sits outside it (e.g. the masthead) |
| Hydration warning mentioning `data-theme` or `style` | Expected on `<html>` and already handled by `suppressHydrationWarning`. Elsewhere, look for client-only values (`localStorage`, `Date.now()`, `Math.random()`) used during render |
| Flash of the wrong theme on reload | `THEME_SCRIPT` isn't running before paint. Check it is still in `<head>` in layout.tsx |
| A hook or `onClick` errors in a component | The component is a Server Component. Add `"use client"` at the top, or move the interactive part into a small client component like `ThemeToggle` |
| A new Tailwind colour class does nothing | The token isn't registered in `@theme inline` |
| No animation at all | The OS has "reduce motion" turned on. Check the Rendering emulation |

### 6.5 Before you commit

```bash
npm run lint      # ESLint
npm run build     # type-check + production build
```

> This project uses Next.js 16. APIs may differ from older versions. Check `node_modules/next/dist/docs/` before using a Next.js API you haven't used in this project (see [AGENTS.md](AGENTS.md)).
