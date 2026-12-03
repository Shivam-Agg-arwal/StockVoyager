// Trade Center (T1–T6): tabs, live prices with sparklines, filter + sector chips, pagination, grid view.
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { FiSearch, FiList, FiGrid, FiX } from "react-icons/fi";
import { useHistory, useMarket, useQuotes } from "../../../api/market";
import { setSearchQuery } from "../../slices/profileSlice";
import { useTradeModals } from "../TradeModals";
import { ALL_STOCKS, companyName, sectorOf } from "../../../utils/stocks";
import { inr, inrShort, pct, tone } from "../../../utils/format";
import IpoPanel from "./IpoPanel";
import WorldPanel from "./WorldPanel";
import OpenOrders from "./OpenOrders";
import { ETFS, ETF_BY } from "../../../data/etfs";
import { Page, PageHeader, Card, Segmented, Logo, Button, Sparkline, Skeleton, Empty, Pager, cx } from "../../ui";

const TABS = ["NIFTY 50", "Gainers", "Losers", "Most traded", "ETFs", "World", "IPOs", "All stocks"];
const PAGE = 25;
const LETTERS = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

function useRows(tab, market) {
    return useMemo(() => {
        if (tab === "All stocks") return ALL_STOCKS.map((s) => ({ symbol: s.SYMBOL, name: s.COMPANY_NAME }));
        const n = market?.nifty50 || [];
        const withName = (r) => ({ ...r, name: companyName(r.symbol) });
        if (tab === "NIFTY 50") return [...n].sort((a, b) => a.symbol.localeCompare(b.symbol)).map(withName);
        if (tab === "Gainers") return n.filter((r) => r.pChange > 0).sort((a, b) => b.pChange - a.pChange).map(withName);
        if (tab === "Losers") return n.filter((r) => r.pChange < 0).sort((a, b) => a.pChange - b.pChange).map(withName);
        if (tab === "Most traded") return (market?.mostActive || []).map(withName);
        if (tab === "ETFs") return ETFS.map((e) => ({ symbol: e.symbol, name: e.name }));
        return [];
    }, [tab, market]);
}

export default function Trading() {
    const { searchQuery } = useSelector((s) => s.profile);
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const { data: market, loading: mLoading } = useMarket();
    const { openBuy, modals } = useTradeModals();

    const [params] = useSearchParams();
    const linked = TABS.find((t) => t.toLowerCase().replace(/\s+/g, "") === (params.get("tab") || "").toLowerCase());
    const [tab, setTab] = useState(searchQuery ? "All stocks" : linked || "NIFTY 50");
    const [q, setQ] = useState(searchQuery || "");
    const [sector, setSector] = useState("All");
    const [view, setView] = useState(() => { try { return localStorage.getItem("sv_trade_view") || "list"; } catch (e) { return "list"; } });
    const [page, setPage] = useState(1);

    useEffect(() => { if (searchQuery) { setQ(searchQuery); setTab("All stocks"); dispatch(setSearchQuery("")); } }, [searchQuery]); // eslint-disable-line
    useEffect(() => { try { localStorage.setItem("sv_trade_view", view); } catch (e) { /* ignore */ } }, [view]);
    useEffect(() => setPage(1), [tab, q, sector]);

    const base = useRows(tab, market);
    const sectors = useMemo(() => {
        const c = {};
        base.forEach((r) => { const s = sectorOf(r.symbol); c[s] = (c[s] || 0) + 1; });
        return Object.entries(c).sort((a, b) => b[1] - a[1]);
    }, [base]);

    const filtered = useMemo(() => {
        const Q = q.trim().toUpperCase();
        return base.filter((r) => (sector === "All" || sectorOf(r.symbol) === sector) && (!Q || r.symbol.includes(Q) || r.name.toUpperCase().includes(Q)));
    }, [base, q, sector]);

    const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
    const view25 = filtered.slice((page - 1) * PAGE, page * PAGE);
    const needQuotes = tab === "All stocks" || tab === "Most traded" || tab === "ETFs" ? view25.map((r) => r.symbol) : [];
    const { quotes, loading: qLoading } = useQuotes(needQuotes);
    const hist = useHistory(view25.map((r) => r.symbol), "1M");
    const rows = view25.map((r) => ({ ...r, ...(quotes[r.symbol] || {}), lastPrice: r.lastPrice ?? quotes[r.symbol]?.lastPrice, pChange: r.pChange ?? quotes[r.symbol]?.pChange }));

    const jump = (L) => {
        const i = filtered.findIndex((r) => (L === "#" ? /^[0-9]/.test(r.name) : r.name.toUpperCase().startsWith(L)));
        if (i >= 0) setPage(Math.floor(i / PAGE) + 1);
    };
    const loadingList = mLoading && tab !== "All stocks";

    return (
        <Page>
            <PageHeader title="Trade Center" subtitle="Buy with virtual money at live NSE prices." />
            <OpenOrders showRecent />

            <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-3">
                    <div className="overflow-x-auto max-w-full"><Segmented options={TABS} value={tab} onChange={(t) => { setTab(t); setSector("All"); }} /></div>
                    {tab !== "IPOs" && tab !== "World" && <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto">
                        <label className="relative flex-1 sm:flex-none">
                            <span className="sr-only">Filter stocks</span>
                            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                            <input id="trade-filter" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name or symbol"
                                className="h-10 w-full sm:w-60 pl-9 pr-8 text-sm rounded-[10px] bg-surface border border-line outline-none focus:border-accent/40 focus:ring-4 focus:ring-accent/10" />
                            {q && <button type="button" aria-label="Clear filter" onClick={() => setQ("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"><FiX /></button>}
                        </label>
                        <Segmented options={[{ value: "list", label: <FiList aria-label="List view" /> }, { value: "grid", label: <FiGrid aria-label="Grid view" /> }]} value={view} onChange={setView} />
                    </div>}
                </div>
                {tab === "ETFs" && (
                    <p className="text-[13px] text-muted max-w-[70ch]">An ETF is a basket of many stocks (or gold, or US companies) that you buy like a single share. One NIFTY 50 ETF unit spreads your money across 50 companies, which is why it's a common first investment.</p>
                )}
                {!["IPOs", "ETFs", "World"].includes(tab) && <div className="flex flex-wrap gap-1.5">
                    {[["All", base.length], ...sectors].map(([s, n]) => (
                        <button key={s} type="button" onClick={() => setSector(s)}
                            className={cx("h-8 px-3 rounded-full text-[13px] font-medium border transition", sector === s ? "bg-soft text-accent border-accent/30" : "bg-surface text-muted border-line hover:text-ink")}>
                            {s} <span className="tnum opacity-70 ml-0.5">{n}</span>
                        </button>
                    ))}
                </div>}
                {tab === "All stocks" && !q && sector === "All" && (
                    <div className="flex flex-wrap gap-0.5 text-[12px]" aria-label="Jump to letter">
                        {LETTERS.map((L) => <button key={L} type="button" onClick={() => jump(L)} className="w-7 h-7 rounded-md text-muted hover:bg-soft hover:text-accent font-medium">{L}</button>)}
                    </div>
                )}
            </div>

            {tab === "IPOs" ? (
                <IpoPanel />
            ) : tab === "World" ? (
                <WorldPanel onBuy={openBuy} />
            ) : loadingList ? (
                <Card className="p-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12 my-2" />)}</Card>
            ) : filtered.length === 0 ? (
                <Card><Empty icon={<FiSearch />} title="No stocks match">Try a different name, or switch to All stocks to search every NSE listing.</Empty></Card>
            ) : view === "list" ? (
                <Card className="p-2 md:p-3 min-w-0">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm min-w-[640px]">
                            <thead>
                                <tr>
                                    {["Company", "1 month", "Price", "Change", tab === "Most traded" ? "Traded today" : "", ""].map((h, i) => (
                                        <th key={i} className={cx("label font-medium py-2 px-3 text-left", i >= 2 && i <= 4 && "text-right")}>{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.symbol} onClick={() => navigate(`/dashboard/stockView/${r.symbol}`)} className="border-t border-line cursor-pointer hover:bg-soft/40 transition-colors">
                                        <td className="py-2.5 px-3">
                                            <div className="flex items-center gap-3">
                                                <Logo text={r.name} size={34} />
                                                <div className="min-w-0">
                                                    <div className="font-semibold">{r.symbol}</div>
                                                    <div className="text-xs text-muted truncate max-w-[260px]">{ETF_BY.get(r.symbol) ? `${ETF_BY.get(r.symbol).kind} ETF · ${ETF_BY.get(r.symbol).tracks}` : r.name}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-3"><Sparkline points={hist[r.symbol]} width={84} height={26} /></td>
                                        <td className="px-3 text-right tnum font-medium">{r.lastPrice != null ? inr(r.lastPrice) : qLoading ? <Skeleton className="w-16 h-4 ml-auto" /> : <span className="text-muted" title="No live price from NSE for this symbol">—</span>}</td>
                                        <td className={cx("px-3 text-right tnum font-medium", tone(r.pChange))}>{r.pChange != null ? pct(r.pChange) : ""}</td>
                                        <td className="px-3 text-right tnum text-muted">{r.turnoverCr && tab === "Most traded" ? inrShort(r.turnoverCr * 1e7) : ""}</td>
                                        <td className="px-3 text-right">
                                            <Button kind="primary" size="sm" disabled={!r.lastPrice} onClick={(e) => { e.stopPropagation(); openBuy(r.symbol, r.lastPrice); }}>Buy</Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                    {rows.map((r) => (
                        <Card key={r.symbol} as="button" type="button" onClick={() => navigate(`/dashboard/stockView/${r.symbol}`)}
                            className="p-4 text-left hover:border-accent/40 hover:-translate-y-0.5 transition flex flex-col gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <Logo text={r.name} size={30} />
                                <div className="min-w-0">
                                    <div className="font-semibold text-sm">{r.symbol}</div>
                                    <div className="text-[11px] text-muted truncate">{r.name}</div>
                                </div>
                            </div>
                            <Sparkline points={hist[r.symbol]} width={160} height={34} fill className="w-full h-auto" />
                            <div className="flex items-end justify-between tnum">
                                <span className="font-medium">{r.lastPrice != null ? inr(r.lastPrice) : "—"}</span>
                                <span className={cx("text-[13px] font-medium", tone(r.pChange))}>{r.pChange != null ? pct(r.pChange) : ""}</span>
                            </div>
                        </Card>
                    ))}
                </div>
            )}

            {tab !== "IPOs" && tab !== "World" && <div className="flex items-center justify-between">
                <span className="text-[13px] text-muted tnum">{filtered.length ? `${(page - 1) * PAGE + 1}–${Math.min(page * PAGE, filtered.length)} of ${filtered.length}` : ""}</span>
                <Pager page={page} pages={pages} onPage={setPage} />
            </div>}
            {modals}
        </Page>
    );
}
