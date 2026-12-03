// Live holdings: joins the user's positions with current NSE quotes.
import { useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import { useQuotes } from "../../api/market";
import { recordSnapshot } from "../../api/me";
import { companyName, sectorOf } from "../../utils/stocks";

export default function usePortfolio({ snapshot = false } = {}) {
    const { user } = useSelector((s) => s.profile);
    const positions = (user?.portfolio || []).filter((p) => p && p.quantity > 0);
    const { quotes, loading, updatedAt } = useQuotes(positions.map((p) => p.stockSymbol));

    const result = useMemo(() => {
        const holdings = positions.map((p) => {
            const q = quotes[p.stockSymbol];
            const ltp = q?.lastPrice ?? null;
            const invested = p.buy_cost;
            const value = ltp != null ? ltp * p.quantity : null;
            const pnl = value != null ? value - invested : null;
            return {
                id: p._id,
                symbol: p.stockSymbol,
                name: companyName(p.stockSymbol),
                sector: sectorOf(p.stockSymbol),
                qty: p.quantity,
                avg: invested / p.quantity,
                invested,
                ltp,
                quote: q,
                value,
                pnl,
                pnlPct: pnl != null && invested ? (pnl / invested) * 100 : null,
                day: q?.change != null ? q.change * p.quantity : null,
            };
        });
        const priced = holdings.filter((h) => h.value != null);
        const invested = holdings.reduce((a, h) => a + h.invested, 0);
        const value = priced.length === holdings.length ? priced.reduce((a, h) => a + h.value, 0) : null;
        const day = priced.reduce((a, h) => a + (h.day || 0), 0);
        const pnl = value != null ? value - invested : null;
        const prevValue = value != null ? value - day : null;
        return {
            holdings,
            totals: {
                invested,
                value,
                pnl,
                pnlPct: pnl != null && invested ? (pnl / invested) * 100 : null,
                day: holdings.length ? day : 0,
                dayPct: prevValue ? (day / prevValue) * 100 : null,
                cash: user?.walletBalance ?? 0,
                ipoBlocked: user?.ipoBlocked || 0,
                netWorth: value != null ? (user?.walletBalance ?? 0) + (user?.ipoBlocked || 0) + value : null,
            },
        };
    }, [user, quotes]); // eslint-disable-line react-hooks/exhaustive-deps

    const settled = !loading && (positions.length === 0 || result.totals.value != null);

    // record a history point (server keeps at most one every 6 hours)
    useEffect(() => {
        if (snapshot && settled && positions.length) recordSnapshot(result.totals.value, result.totals.invested);
    }, [snapshot, settled]); // eslint-disable-line react-hooks/exhaustive-deps

    return { ...result, loading: !settled, updatedAt, user };
}
