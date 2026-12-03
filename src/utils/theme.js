import { useEffect, useState } from "react";

const KEY = "sv_theme";
const listeners = new Set();

export function getTheme() {
    return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

const mq = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

export function getThemePref() {
    try { return localStorage.getItem(KEY) || "light"; } catch (e) { return "light"; }
}

/** t: "light" | "dark" | "auto" */
export function setTheme(t) {
    const dark = t === "dark" || (t === "auto" && mq?.matches);
    document.documentElement.classList.toggle("dark", !!dark);
    try { localStorage.setItem(KEY, t); } catch (e) { /* ignore */ }
    listeners.forEach((f) => f(getTheme()));
}
mq?.addEventListener?.("change", () => { if (getThemePref() === "auto") setTheme("auto"); });

export function useTheme() {
    const [theme, set] = useState(getTheme);
    useEffect(() => { listeners.add(set); return () => listeners.delete(set); }, []);
    return [theme, (t) => setTheme(t)];
}
