"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import {
  THEME_PREFERENCES,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();

function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

function resolve(pref: ThemePreference): ResolvedTheme {
  return pref === "system" ? (matchMedia(DARK_QUERY).matches ? "dark" : "light") : pref;
}

function applyTheme(pref: ThemePreference) {
  const resolved = resolve(pref);
  const root = document.documentElement;
  root.setAttribute("data-theme", resolved);
  root.style.colorScheme = resolved;
}

function setPreference(pref: ThemePreference) {
  try {
    if (pref === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {}
  applyTheme(pref);
  listeners.forEach((l) => l());
}

/**
 * Switches theme with a circular "ink spread" reveal: the new theme grows out
 * of the clicked button until it covers the screen. Falls back to an instant
 * switch without View Transitions support, with reduced motion, or when the
 * visible theme would not change (e.g. dark -> system while the OS is dark).
 */
function switchTheme(pref: ThemePreference, button: HTMLElement, e: React.MouseEvent) {
  const root = document.documentElement;
  const unchanged = root.getAttribute("data-theme") === resolve(pref);
  if (
    unchanged ||
    !document.startViewTransition ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    setPreference(pref);
    return;
  }

  // Keyboard activation reports (0,0): use the button centre instead.
  const rect = button.getBoundingClientRect();
  const x = e.detail > 0 ? e.clientX : rect.left + rect.width / 2;
  const y = e.detail > 0 ? e.clientY : rect.top + rect.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

  // flushSync so the snapshot includes React's re-render (active button).
  const transition = document.startViewTransition(() => {
    flushSync(() => setPreference(pref));
  });
  transition.ready
    .then(() => {
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 700,
          easing: "cubic-bezier(0.65, 0, 0.35, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Keep other open tabs in sync.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_STORAGE_KEY) return;
    applyTheme(readPreference());
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const ICONS: Record<ThemePreference, React.ReactNode> = {
  light: (
    <path d="M12 4V2m0 20v-2m8-8h2M2 12h2m13.66-5.66 1.41-1.41M4.93 19.07l1.41-1.41m0-11.32L4.93 4.93m14.14 14.14-1.41-1.41M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" />
  ),
  dark: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />,
  system: <path d="M4 5h16v11H4zM8 20h8m-4-4v4" />,
};

export function ThemeToggle() {
  // Server snapshot is null: the active button is highlighted only after
  // hydration, avoiding a hydration mismatch.
  const pref = useSyncExternalStore(subscribe, readPreference, () => null);

  useLayoutEffect(() => {
    // Re-apply after React's dev Strict Mode remount clears <html> attributes
    // (a no-op in production, where the inline script already did this).
    applyTheme(readPreference());

    // Follow OS changes while in "system" mode.
    const mq = matchMedia(DARK_QUERY);
    const onChange = () => {
      if (readPreference() === "system") applyTheme("system");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      className="inline-flex divide-x divide-rule border border-rule"
    >
      {THEME_PREFERENCES.map((p) => {
        const active = pref === p;
        return (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${p[0].toUpperCase()}${p.slice(1)} theme`}
            title={`${p[0].toUpperCase()}${p.slice(1)}`}
            onClick={(e) => switchTheme(p, e.currentTarget, e)}
            className={`inline-flex h-8 w-8 items-center justify-center transition-colors ${
              active ? "bg-ink text-paper" : "text-ink-3 hover:bg-paper-2 hover:text-ink"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className={`h-3.5 w-3.5 ${active ? "motion-safe:animate-[theme-icon-pop_450ms_cubic-bezier(0.22,1,0.36,1)]" : ""}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              {ICONS[p]}
            </svg>
          </button>
        );
      })}
    </div>
  );
}
