// 404 (N1, N2, N4, N5): "crashed" chart, way back, stock search, close matches for unknown symbols.
import React, { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { FiSearch } from "react-icons/fi";
import { ALL_STOCKS } from "../../utils/stocks";
import { Card, Button, Logo } from "../ui";

function CrashChart() {
    return (
        <svg viewBox="0 0 320 120" className="w-full max-w-[360px] h-auto mx-auto" aria-hidden="true">
            <defs>
                <linearGradient id="nf-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="rgb(var(--down))" stopOpacity=".18" /><stop offset="1" stopColor="rgb(var(--down))" stopOpacity="0" /></linearGradient>
            </defs>
            {[30, 60, 90].map((y) => <line key={y} x1="0" x2="320" y1={y} y2={y} stroke="rgb(var(--line))" strokeDasharray="3 5" />)}
            <path d="M0,36 L30,32 L60,40 L90,28 L120,34 L150,24 L180,30 L200,26 L214,104 L240,98 L270,102 L320,100 L320,120 L0,120 Z" fill="url(#nf-fill)" />
            <path d="M0,36 L30,32 L60,40 L90,28 L120,34 L150,24 L180,30 L200,26 L214,104 L240,98 L270,102 L320,100" fill="none" stroke="rgb(var(--down))" strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="214" cy="104" r="4.5" fill="rgb(var(--down))" />
            <text x="222" y="82" fontSize="18" fontWeight="600" fill="rgb(var(--down))" fontFamily="Geist, sans-serif">−404</text>
        </svg>
    );
}

// rough similarity: shared prefix + letters in common
function closest(sym, n = 5) {
    const S = sym.toUpperCase();
    const score = (t) => {
        let p = 0; while (p < S.length && p < t.length && S[p] === t[p]) p++;
        const common = [...new Set(S)].filter((ch) => t.includes(ch)).length;
        return p * 3 + common - Math.abs(t.length - S.length) * 0.5;
    };
    return [...ALL_STOCKS].map((s) => ({ s, k: Math.max(score(s.SYMBOL), score(s.COMPANY_NAME.toUpperCase().replace(/[^A-Z]/g, "")) - 2) }))
        .sort((a, b) => b.k - a.k).slice(0, n).map((x) => x.s);
}

export default function NotFound({ symbol }) {
    const navigate = useNavigate();
    const { user } = useSelector((s) => s.profile);
    const [q, setQ] = useState("");
    const matches = useMemo(() => (symbol ? closest(symbol) : []), [symbol]);

    const go = (e) => {
        e.preventDefault();
        const Q = q.trim().toUpperCase();
        if (!Q) return;
        const hit = ALL_STOCKS.find((s) => s.SYMBOL === Q) || ALL_STOCKS.find((s) => s.SYMBOL.startsWith(Q) || s.COMPANY_NAME.toUpperCase().includes(Q));
        navigate(hit ? `/dashboard/stockView/${hit.SYMBOL}` : "/dashboard/tradeCenter");
    };

    return (
        <div className="min-h-[calc(100vh-4rem)] grid place-items-center bg-page px-4 py-10">
            <Card className="w-full max-w-[560px] p-8 text-center">
                <CrashChart />
                <h1 className="text-[22px] md:text-[26px] font-medium tracking-[-0.025em] mt-4">
                    {symbol ? `No stock called "${symbol}"` : "This page crashed harder than a penny stock"}
                </h1>
                <p className="text-muted mt-1.5">
                    {symbol ? "NSE doesn't list this symbol. It may have been renamed, merged or delisted." : "The link may be old, or the page has moved."}
                </p>

                {symbol && matches.length > 0 && (
                    <div className="mt-5 text-left">
                        <div className="label mb-2">Did you mean</div>
                        <div className="flex flex-col">
                            {matches.map((m) => (
                                <button key={m.SYMBOL} type="button" onClick={() => navigate(`/dashboard/stockView/${m.SYMBOL}`)}
                                    className="flex items-center gap-3 py-2 px-2 -mx-2 rounded-lg hover:bg-soft/60 text-left">
                                    <Logo text={m.COMPANY_NAME} size={28} />
                                    <span className="text-sm font-semibold">{m.SYMBOL}</span>
                                    <span className="text-xs text-muted truncate">{m.COMPANY_NAME}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {user && (
                    <form onSubmit={go} className="mt-6 flex gap-2">
                        <label htmlFor="nf-search" className="sr-only">Search a stock</label>
                        <div className="relative flex-1">
                            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                            <input id="nf-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a stock, e.g. TCS"
                                className="h-10 w-full pl-9 pr-3 text-sm rounded-[10px] bg-sunken border border-transparent outline-none focus:border-accent/40 focus:bg-surface" />
                        </div>
                        <Button type="submit" kind="ghost">Search</Button>
                    </form>
                )}
                <Button className="mt-4" onClick={() => navigate(user ? "/dashboard/profile" : "/login")}>
                    {user ? "Back to dashboard" : "Go to login"}
                </Button>
            </Card>
        </div>
    );
}
