"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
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

function applyTheme(pref: ThemePreference) {
  const resolved: ResolvedTheme =
    pref === "system" ? (matchMedia(DARK_QUERY).matches ? "dark" : "light") : pref;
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
      className="inline-flex rounded-full border border-zinc-300 bg-white p-0.5 dark:border-zinc-700 dark:bg-zinc-900"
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
            onClick={() => setPreference(p)}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition ${
              active
                ? "bg-indigo-600 text-white"
                : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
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
