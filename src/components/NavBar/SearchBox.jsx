// G3: search with instant results (symbol, name, live price, change).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { symbolMapping } from "../../data/Symbol";
import { useQuotes } from "../../api/market";
import { setSearchQuery } from "../slices/profileSlice";
import { inr, pct, tone } from "../../utils/format";
import { Logo, cx } from "../ui";

function rank(q) {
    const Q = q.trim().toUpperCase();
    if (!Q) return [];
    const starts = [], contains = [];
    for (const s of symbolMapping) {
        const sym = s.SYMBOL, name = s.COMPANY_NAME.toUpperCase();
        if (sym.startsWith(Q) || name.startsWith(Q)) starts.push(s);
        else if (sym.includes(Q) || name.includes(Q)) contains.push(s);
        if (starts.length >= 6) break;
    }
    return [...starts, ...contains].slice(0, 6);
}

export default function SearchBox() {
    const [q, setQ] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const box = useRef(null);

    const results = useMemo(() => rank(q), [q]);
    const { quotes, loading } = useQuotes(open ? results.map((r) => r.SYMBOL) : [], { poll: 0 });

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

    const go = (sym) => { setOpen(false); setQ(""); navigate(`/dashboard/stockView/${sym}`); };
    const seeAll = () => { dispatch(setSearchQuery(q)); setOpen(false); navigate("/dashboard/tradeCenter"); };

    const onKey = (e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length)); }
        else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
        else if (e.key === "Enter") { e.preventDefault(); active < results.length && results[active] ? go(results[active].SYMBOL) : q && seeAll(); }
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
                placeholder="Search by Company Name"
                value={q}
                onChange={(e) => { setQ(e.target.value); setOpen(true); }}
                onFocus={() => setOpen(true)}
                onKeyDown={onKey}
            />
            <kbd className="hidden md:grid absolute right-3 top-1/2 -translate-y-1/2 place-items-center h-5 min-w-5 px-1 rounded border border-line text-[11px] text-muted font-mono">/</kbd>

            {open && q.trim() && (
                <div id="search-results" role="listbox" className="absolute z-50 left-0 right-0 mt-2 bg-surface border border-line rounded-2xl shadow-pop overflow-hidden animate-fadeUp">
                    {results.length === 0 && <div className="px-4 py-5 text-sm text-muted">No NSE stock matches "{q}". Try the symbol, like TCS or INFY.</div>}
                    {results.map((r, i) => {
                        const qt = quotes[r.SYMBOL];
                        return (
                            <button key={r.SYMBOL} type="button" role="option" aria-selected={i === active}
                                onMouseEnter={() => setActive(i)} onClick={() => go(r.SYMBOL)}
                                className={cx("w-full flex items-center gap-3 px-4 py-2.5 text-left", i === active && "bg-soft/70")}>
                                <Logo text={r.COMPANY_NAME} size={30} />
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-semibold text-ink">{r.SYMBOL}</div>
                                    <div className="text-xs text-muted truncate">{r.COMPANY_NAME}</div>
                                </div>
                                <div className="text-right tnum">
                                    <div className="text-sm text-ink">{qt ? inr(qt.lastPrice) : loading ? <span className="inline-block w-14 h-3 rounded bg-sunken animate-pulse" /> : <span className="text-muted">—</span>}</div>
                                    <div className={cx("text-xs", tone(qt?.pChange))}>{qt ? pct(qt.pChange) : ""}</div>
                                </div>
                            </button>
                        );
                    })}
                    {results.length > 0 && (
                        <button type="button" onClick={seeAll} onMouseEnter={() => setActive(results.length)}
                            className={cx("w-full text-left px-4 py-2.5 text-[13px] text-accent border-t border-line", active === results.length && "bg-soft/70")}>
                            See all matches in Trade Center →
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
