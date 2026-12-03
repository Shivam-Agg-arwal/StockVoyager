// Universal search: Indian stocks and ETFs (bundled list), any US stock or ETF (Finnhub search),
// and markets (Sensex, Nasdaq, gold, crude…) that open the World tab. Live price and change for each result.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { FiGlobe, FiBarChart2 } from "react-icons/fi";
import { symbolMapping } from "../../data/Symbol";
import { ETF_BY } from "../../data/etfs";
import { useQuotes, PY_URL } from "../../api/market";
import { setSearchQuery } from "../slices/profileSlice";
import { inr, pct, tone } from "../../utils/format";
import { Logo, cx } from "../ui";

const WORLD = "/dashboard/tradeCenter?tab=world";
const MARKETS = [
    { name: "SENSEX", about: "BSE index · India's 30 biggest companies", keys: ["sensex", "bse"] },
    { name: "NIFTY 50", about: "NSE index · India's 50 biggest companies", keys: ["nifty", "nifty 50", "nifty50"] },
    { name: "NIFTY BANK", about: "NSE index · banks", keys: ["bank nifty", "banknifty", "nifty bank"] },
    { name: "NASDAQ 100", about: "US index · big tech", keys: ["nasdaq", "ndx"] },
    { name: "S&P 500", about: "US index · 500 large companies", keys: ["s&p", "sp500", "s and p", "spx"] },
    { name: "DOW JONES", about: "US index · 30 blue chips", keys: ["dow", "dow jones"] },
    { name: "Gold", about: "Commodity · MCX and global price", keys: ["gold", "sona"] },
    { name: "Silver", about: "Commodity · MCX and global price", keys: ["silver", "chandi"] },
    { name: "Crude oil", about: "Commodity · MCX and global price", keys: ["crude", "oil", "brent"] },
    { name: "Natural gas", about: "Commodity", keys: ["natural gas", "gas"] },
    { name: "Copper", about: "Commodity", keys: ["copper"] },
    { name: "USD/INR", about: "Dollar to rupee rate", keys: ["usd", "dollar", "inr", "rupee"] },
];

const kindOf = (sym) => (/\.US$/.test(sym) ? "US" : ETF_BY.has(sym) ? "ETF" : "NSE");

function localMatches(q) {
    const Q = q.trim().toUpperCase();
    if (!Q) return [];
    const starts = [], contains = [];
    for (const s of symbolMapping) {
        const sym = s.SYMBOL, name = s.COMPANY_NAME.toUpperCase();
        if (sym.startsWith(Q) || sym.replace(".US", "") === Q || name.startsWith(Q)) starts.push(s);
        else if (sym.includes(Q) || name.includes(Q)) contains.push(s);
        if (starts.length >= 6) break;
    }
    return [...starts, ...contains].slice(0, 5).map((s) => ({ key: s.SYMBOL, symbol: s.SYMBOL, name: s.COMPANY_NAME.replace(/ \(US\)$/, ""), kind: kindOf(s.SYMBOL) }));
}

function marketMatches(q) {
    const Q = q.trim().toLowerCase();
    if (Q.length < 2) return [];
    return MARKETS.filter((m) => m.keys.some((k) => k.startsWith(Q) || Q.startsWith(k)) || m.name.toLowerCase().startsWith(Q))
        .slice(0, 2).map((m) => ({ key: `m:${m.name}`, name: m.name, about: m.about, kind: "MARKET", to: WORLD }));
}

// any US stock or ETF by name or ticker, debounced, through our own server (it caches answers)
function useUsSearch(q) {
    const [res, setRes] = useState([]);
    useEffect(() => {
        const Q = q.trim();
        if (Q.length < 2) { setRes([]); return undefined; }
        let alive = true;
        const t = setTimeout(() => {
            fetch(`${PY_URL}/market/world/search?q=${encodeURIComponent(Q)}`).then((r) => r.json())
                .then((d) => alive && setRes(Array.isArray(d) ? d : [])).catch(() => alive && setRes([]));
        }, 280);
        return () => { alive = false; clearTimeout(t); };
    }, [q]);
    return res;
}

const BADGE = { NSE: "bg-soft text-accent", ETF: "bg-goldsoft text-gold", US: "bg-[#ece9ff] text-[#5b4bd6] dark:bg-[#2a2350] dark:text-[#b7abff]", MARKET: "bg-sunken text-muted" };

export default function SearchBox() {
    const [q, setQ] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const box = useRef(null);

    const local = useMemo(() => localMatches(q), [q]);
    const markets = useMemo(() => marketMatches(q), [q]);
    const usRemote = useUsSearch(open ? q : "");
    const results = useMemo(() => {
        const seen = new Set(local.map((r) => r.symbol));
        const us = usRemote.filter((r) => !seen.has(r.symbol)).slice(0, 4).map((r) => ({ key: r.symbol, symbol: r.symbol, name: r.name, kind: "US" }));
        return [...markets, ...local, ...us].slice(0, 9);
    }, [local, markets, usRemote]);
    const symbols = results.filter((r) => r.symbol).map((r) => r.symbol);
    const { quotes, loading } = useQuotes(open ? symbols : [], { poll: 0 });

    useEffect(() => setActive(0), [q]);
    useEffect(() => {
        const close = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
        const key = (e) => {
            if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement?.tagName)) {
                e.preventDefault(); box.current?.querySelector("input")?.focus();
            }
        };
        document.addEventListener("mousedown", close);
        document.addEventListener("keydown", key);
        return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", key); };
    }, []);

    const go = (r) => { setOpen(false); setQ(""); navigate(r.to || `/dashboard/stockView/${r.symbol}`); };
    const seeAll = () => { dispatch(setSearchQuery(q)); setOpen(false); navigate("/dashboard/tradeCenter"); };

    const onKey = (e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length)); }
        else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
        else if (e.key === "Enter") { e.preventDefault(); active < results.length && results[active] ? go(results[active]) : q && seeAll(); }
        else if (e.key === "Escape") { setOpen(false); e.currentTarget.blur(); }
    };

    return (
        <div ref={box} className="relative w-full">
            <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink pointer-events-none" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="m19 19-4-4m0-7A7 7 0 1 1 1 8a7 7 0 0 1 14 0Z" />
            </svg>
            <input
                id="global-search" type="text" autoComplete="off" role="combobox" aria-expanded={open && !!q} aria-controls="search-results"
                className="block w-full h-11 pl-10 pr-3 md:pr-12 text-sm text-ink placeholder:text-muted bg-sunken/70 border border-transparent rounded-xl outline-none transition focus:bg-surface focus:border-accent/40 focus:ring-4 focus:ring-accent/10"
                placeholder="Search stocks, US stocks, ETFs, Sensex, gold…"
                value={q}
                onChange={(e) => { setQ(e.target.value); setOpen(true); }}
                onFocus={() => setOpen(true)}
                onKeyDown={onKey}
            />
            <kbd className="hidden md:grid absolute right-3 top-1/2 -translate-y-1/2 place-items-center h-5 min-w-5 px-1 rounded border border-line text-[11px] text-muted font-mono">/</kbd>

            {open && q.trim() && (
                <div id="search-results" role="listbox" className="absolute z-50 left-0 right-0 mt-2 bg-surface border border-line rounded-2xl shadow-pop overflow-hidden animate-fadeUp">
                    {results.length === 0 && <div className="px-4 py-5 text-sm text-muted">Nothing matches "{q}". Try a name or symbol, like TCS, Apple, Sensex or gold.</div>}
                    {results.map((r, i) => {
                        const qt = r.symbol && quotes[r.symbol];
                        const usd = qt?.usd;
                        return (
                            <button key={r.key} type="button" role="option" aria-selected={i === active}
                                onMouseEnter={() => setActive(i)} onClick={() => go(r)}
                                className={cx("w-full flex items-center gap-3 px-4 py-2.5 text-left", i === active && "bg-soft/70")}>
                                {r.kind === "MARKET"
                                    ? <span className="w-[30px] h-[30px] rounded-full bg-sunken text-muted grid place-items-center shrink-0">{/gold|silver|crude|gas|copper/i.test(r.name) ? <FiBarChart2 /> : <FiGlobe />}</span>
                                    : <Logo text={r.name} size={30} />}
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-sm font-semibold text-ink">{r.symbol ? r.symbol.replace(/\.US$/, "") : r.name}</span>
                                        <span className={cx("text-[10px] font-semibold tracking-[0.05em] px-1.5 py-[1px] rounded", BADGE[r.kind])}>{r.kind === "MARKET" ? "MARKETS" : r.kind}</span>
                                    </div>
                                    <div className="text-xs text-muted truncate">{r.kind === "MARKET" ? r.about : r.name}</div>
                                </div>
                                {r.kind !== "MARKET" && (
                                    <div className="text-right tnum">
                                        <div className="text-sm text-ink">{qt ? inr(qt.lastPrice) : loading ? <span className="inline-block w-14 h-3 rounded bg-sunken animate-pulse" /> : <span className="text-muted">—</span>}</div>
                                        <div className={cx("text-xs", tone(qt?.pChange))}>{qt ? `${usd ? `$${Number(usd).toFixed(2)} · ` : ""}${pct(qt.pChange)}` : ""}</div>
                                    </div>
                                )}
                                {r.kind === "MARKET" && <span className="text-xs text-accent font-medium">World →</span>}
                            </button>
                        );
                    })}
                    {results.some((r) => r.kind !== "MARKET") && (
                        <button type="button" onClick={seeAll} onMouseEnter={() => setActive(results.length)}
                            className={cx("w-full text-left px-4 py-2.5 text-[13px] text-accent border-t border-line", active === results.length && "bg-soft/70")}>
                            See all Indian matches in Trade Center →
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
