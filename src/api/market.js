// Client for the Python market endpoints (pyserver/PythonServer/market.py).
// Each hook shares one cache across components so pages never double-fetch.
import { useEffect, useRef, useState } from "react";

export const PY_URL = import.meta.env.VITE_PY_URL || "http://localhost:5001";

async function getJSON(path, body) {
    const res = await fetch(PY_URL + path, body
        ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
        : undefined);
    if (!res.ok) throw new Error(`Market data unavailable (${res.status})`);
    return res.json();
}

/* ---------- snapshot: NIFTY 50 quotes, movers, indices, status ---------- */
const snap = { data: null, error: null, at: 0, inflight: null, subs: new Set() };

function loadSnapshot(force) {
    if (!force && snap.data && Date.now() - snap.at < 55_000) return Promise.resolve(snap.data);
    if (snap.inflight) return snap.inflight;
    snap.inflight = getJSON("/market/snapshot")
        .then((d) => { snap.data = d; snap.error = null; snap.at = Date.now(); return d; })
        .catch((e) => { snap.error = e; })
        .finally(() => { snap.inflight = null; snap.subs.forEach((f) => f()); });
    return snap.inflight;
}

export function useMarket({ poll = 60_000 } = {}) {
    const [, bump] = useState(0);
    useEffect(() => {
        const f = () => bump((x) => x + 1);
        snap.subs.add(f);
        loadSnapshot();
        const id = poll ? setInterval(() => loadSnapshot(true), poll) : null;
        return () => { snap.subs.delete(f); if (id) clearInterval(id); };
    }, [poll]);
    return { data: snap.data, error: snap.error, loading: !snap.data && !snap.error, updatedAt: snap.at };
}

/* ---------- quotes for arbitrary symbols ---------- */
const quoteCache = new Map(); // symbol -> { q, at }

export async function fetchQuotes(symbols, maxAge = 45_000) {
    const now = Date.now();
    const need = symbols.filter((s) => !quoteCache.has(s) || now - quoteCache.get(s).at > maxAge);
    if (need.length) {
        for (let i = 0; i < need.length; i += 60) {
            const chunk = need.slice(i, i + 60);
            const d = await getJSON("/market/quotes", { symbols: chunk });
            chunk.forEach((s) => d[s] && quoteCache.set(s, { q: d[s], at: now }));
        }
    }
    const out = {};
    symbols.forEach((s) => { if (quoteCache.has(s)) out[s] = quoteCache.get(s).q; });
    return out;
}

export function useQuotes(symbols, { poll = 60_000 } = {}) {
    const key = [...new Set(symbols.filter(Boolean))].sort().join(",");
    const [state, setState] = useState({ quotes: {}, loading: !!key, updatedAt: 0, error: null });
    useEffect(() => {
        if (!key) { setState({ quotes: {}, loading: false, updatedAt: 0, error: null }); return; }
        let alive = true;
        const list = key.split(",");
        const run = (maxAge) => fetchQuotes(list, maxAge)
            .then((quotes) => alive && setState({ quotes, loading: false, updatedAt: Date.now(), error: null }))
            .catch((error) => alive && setState((s) => ({ ...s, loading: false, error })));
        run();
        const id = poll ? setInterval(() => run(poll - 5000), poll) : null;
        return () => { alive = false; if (id) clearInterval(id); };
    }, [key, poll]);
    return state;
}

/* ---------- price history for sparklines/charts ---------- */
const histCache = new Map(); // `${sym}:${days}` -> points

export function useHistory(symbols, days = "1M") {
    const key = [...new Set(symbols.filter(Boolean))].join(",");
    const [, bump] = useState(0);
    const pending = useRef(new Set());
    useEffect(() => {
        if (!key) return;
        const need = key.split(",").filter((s) => !histCache.has(`${s}:${days}`) && !pending.current.has(`${s}:${days}`));
        if (!need.length) return;
        need.forEach((s) => pending.current.add(`${s}:${days}`));
        getJSON("/market/history", { symbols: need, days })
            .then((d) => { need.forEach((s) => histCache.set(`${s}:${days}`, d[s] || [])); bump((x) => x + 1); })
            .catch(() => need.forEach((s) => pending.current.delete(`${s}:${days}`)));
    }, [key, days]);
    const out = {};
    key.split(",").forEach((s) => { const h = histCache.get(`${s}:${days}`); if (h) out[s] = h; });
    return out;
}

export async function fetchIndexHistory(index = "NIFTY 50", flag = "3M") {
    return getJSON(`/market/index_history?index=${encodeURIComponent(index)}&flag=${flag}`);
}

/* ---------- market open / closed (G4) ---------- */
// NSE cash market: Mon–Fri, 09:15–15:30 IST, minus exchange holidays.
export function marketClock(holidays = [], now = new Date()) {
    const ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
    const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const holidaySet = new Set(holidays.map((h) => h.date));
    const isTradingDay = (d) => d.getDay() !== 0 && d.getDay() !== 6 && !holidaySet.has(ymd(d));
    const mins = ist.getHours() * 60 + ist.getMinutes();
    const OPEN = 9 * 60 + 15, CLOSE = 15 * 60 + 30;
    if (isTradingDay(ist) && mins >= OPEN && mins < CLOSE) {
        return { open: true, minutesLeft: CLOSE - mins };
    }
    // find next opening
    const next = new Date(ist);
    if (!(isTradingDay(ist) && mins < OPEN)) next.setDate(next.getDate() + 1);
    let guard = 0;
    while (!isTradingDay(next) && guard++ < 15) next.setDate(next.getDate() + 1);
    next.setHours(9, 15, 0, 0);
    const holidayToday = holidays.find((h) => h.date === ymd(ist));
    return { open: false, nextOpen: next, minutesUntil: Math.round((next - ist) / 60000), holidayToday };
}

/* ---------- world markets: indices, commodities, US stocks, USD/INR ---------- */
export const fetchWorld = () => getJSON("/market/world/overview");
export const fetchUsProfile = (symbol) => getJSON(`/market/world/us/${encodeURIComponent(symbol)}/profile`);
export function useWorld({ poll = 60_000 } = {}) {
    const [state, setState] = useState({ data: null, error: null });
    useEffect(() => {
        let alive = true;
        const load = () => fetchWorld().then((d) => alive && setState({ data: d, error: null })).catch((e) => alive && setState((s) => ({ ...s, error: e })));
        load();
        const t = setInterval(load, poll);
        return () => { alive = false; clearInterval(t); };
    }, [poll]);
    return state;
}
