// Per-device preferences (ST4). Stored in localStorage; components subscribe for live updates.
import { useEffect, useState } from "react";

const DEFAULTS = { chartPeriod: "3M", showMarketChip: true };
const KEY = "sv_prefs";
const subs = new Set();

export function getPrefs() {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch (e) { return { ...DEFAULTS }; }
}
export function setPref(k, v) {
    const next = { ...getPrefs(), [k]: v };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { /* ignore */ }
    subs.forEach((f) => f(next));
}
export function usePrefs() {
    const [p, set] = useState(getPrefs);
    useEffect(() => { subs.add(set); return () => subs.delete(set); }, []);
    return p;
}
