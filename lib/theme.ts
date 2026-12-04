// Shared theme constants + the pre-paint script. No "use client": the root
// layout (a Server Component) imports THEME_SCRIPT from here.

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme";
export const THEME_PREFERENCES: ThemePreference[] = ["light", "dark", "system"];

/**
 * Runs synchronously in <head> while the HTML is parsed, so the saved theme
 * is applied before the first paint (no light→dark flash on reload).
 */
export const THEME_SCRIPT = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");if(p!=="light"&&p!=="dark")p="system";var t=p==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):p;var d=document.documentElement;d.setAttribute("data-theme",t);d.style.colorScheme=t}catch(e){}})()`;
