// Unknown symbols get a helpful page instead of a broken stock view.
// Symbols outside the bundled list (e.g. a stock that listed after an IPO) open if there's a live price.
// US stocks (SYMBOL.US) get their own page.
import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { symbolMapping } from "../../../data/Symbol";
import { fetchQuotes } from "../../../api/market";
import StockView from "./StockView";
import UsStockView from "./UsStockView";
import NotFound from "../../Pages.jsx/NotFound";
import { PageLoading } from "../../ui";

const KNOWN = new Set(symbolMapping.map((s) => s.SYMBOL));

export default function StockGuard() {
    const { symbol } = useParams();
    const sym = String(symbol).toUpperCase();
    const known = KNOWN.has(sym);
    const [live, setLive] = useState(known ? true : null);
    useEffect(() => {
        if (known) { setLive(true); return; }
        setLive(null);
        if (!/^[A-Z0-9&-]{1,20}(\.US)?$/.test(sym)) { setLive(false); return; }
        fetchQuotes([sym]).then((q) => setLive(!!q?.[sym]?.lastPrice)).catch(() => setLive(false));
    }, [sym, known]);
    if (live === null) return <PageLoading />;
    if (!live) return <NotFound symbol={symbol} />;
    return /\.US$/.test(sym) ? <UsStockView /> : <StockView />;
}
