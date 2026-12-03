// Portfolio (P1–P6): live P&L, sector mix, holdings vs NIFTY 50, sortable holdings, starter picks.
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RiStockLine } from "react-icons/ri";
import usePortfolio from "./usePortfolio";
import { useTradeModals } from "./TradeModals";
import { fetchIndexHistory, useHistory, useMarket } from "../../api/market";
import { inr, pct, tone, isNum } from "../../utils/format";
import { SECTOR_COLORS, companyName } from "../../utils/stocks";
import { Page, PageHeader, Card, CardHead, Label, Pill, Segmented, Logo, Button, Empty, Skeleton, cx } from "../ui";
import LineChart from "../ui/LineChart";
import { getPrefs } from "../../utils/prefs";
import Donut from "../ui/Donut";
import OpenOrders from "./TradeCenter/OpenOrders";
import TaxCard from "./TaxCard";

function Summary({ totals, loading }) {
    const cells = [
        { label: "Invested", value: inr(totals.invested) },
        { label: "Current value", value: loading ? null : inr(totals.value) },
        { label: "Total P&L", value: loading ? null : inr(totals.pnl, { sign: true }), sub: !loading && pct(totals.pnlPct), cls: tone(totals.pnl) },
        { label: "Today", value: loading ? null : inr(totals.day, { sign: true }), sub: !loading && pct(totals.dayPct ?? 0), cls: tone(totals.day) },
        { label: "Virtual wallet", value: inr(totals.cash), sub: "cash to invest" },
    ];
    return (
        <Card className="grid grid-cols-2 md:grid-cols-5 divide-line md:divide-x">
            {cells.map((c, i) => (
                <div key={c.label} className={cx("p-5 min-w-0", i > 1 && "border-t md:border-t-0 border-line")}>
                    <Label>{c.label}</Label>
                    <div className={cx("tnum text-[20px] font-medium tracking-[-0.03em] mt-1 truncate", c.cls)}>
                        {c.value ?? <Skeleton className="w-24 h-6" />}
                    </div>
                    {c.sub && <div className={cx("text-[13px] tnum", c.cls || "text-muted")}>{c.sub}</div>}
                </div>
            ))}
        </Card>
    );
}

function Sectors({ holdings, loading }) {
    const slices = useMemo(() => {
        const by = {};
        holdings.forEach((h) => { by[h.sector] = (by[h.sector] || 0) + (h.value ?? h.invested); });
        return Object.entries(by).map(([label, value]) => ({ label, value, color: SECTOR_COLORS[label] || SECTOR_COLORS.Other })).sort((a, b) => b.value - a.value);
    }, [holdings]);
    const total = slices.reduce((a, s) => a + s.value, 0);
    const top = slices[0];
    const topHolding = [...holdings].sort((a, b) => (b.value ?? b.invested) - (a.value ?? a.invested))[0];
    const warnings = [];
    if (top && total && top.value / total >= 0.4 && slices.length > 0) warnings.push(`${top.label} is ${Math.round((top.value / total) * 100)}% of your holdings`);
    if (topHolding && total && (topHolding.value ?? topHolding.invested) / total >= 0.3) warnings.push(`${topHolding.symbol} alone is ${Math.round(((topHolding.value ?? topHolding.invested) / total) * 100)}%`);
    if (holdings.length > 0 && holdings.length < 5) warnings.push(`Only ${holdings.length} stock${holdings.length > 1 ? "s" : ""}: spreading across 8–15 lowers risk`);

    return (
        <Card className="p-5">
            <CardHead title="By sector" />
            {loading && !holdings.length ? <Skeleton className="h-40" /> : (
                <div className="flex flex-col sm:flex-row items-center gap-5">
                    <Donut slices={slices} center={{ value: slices.length, label: slices.length === 1 ? "sector" : "sectors" }} />
                    <ul className="flex-1 w-full min-w-0 space-y-1.5">
                        {slices.map((s) => (
                            <li key={s.label} className="flex items-center gap-2 text-sm">
                                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: s.color }} />
                                <span className="truncate">{s.label}</span>
                                <span className="ml-auto tnum text-muted">{((s.value / total) * 100).toFixed(1)}%</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {warnings.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                    {warnings.map((w) => <span key={w} className="text-xs rounded-full bg-goldsoft text-gold px-2.5 py-1">{w}</span>)}
                </div>
            )}
        </Card>
    );
}

const PERIODS = { "1M": "1M", "3M": "3M", "1Y": "1Y" };

function VsNifty({ holdings }) {
    const [period, setPeriod] = useState(() => getPrefs().chartPeriod);
    const [nifty, setNifty] = useState(null);
    const hist = useHistory(holdings.map((h) => h.symbol), PERIODS[period]);
    useEffect(() => {
        let alive = true;
        setNifty(null);
        fetchIndexHistory("NIFTY 50", period).then((d) => alive && setNifty(d)).catch(() => alive && setNifty([]));
        return () => { alive = false; };
    }, [period]);

    const series = useMemo(() => {
        if (!nifty?.length || holdings.some((h) => !hist[h.symbol])) return null;
        const start = nifty[0][0];
        // basket of current holdings, valued on each NIFTY trading day (carry last known close forward)
        const idx = Object.fromEntries(holdings.map((h) => [h.symbol, 0]));
        const last = {};
        const basket = [];
        for (const [t] of nifty) {
            let v = 0, ok = true;
            for (const h of holdings) {
                const pts = hist[h.symbol];
                while (idx[h.symbol] < pts.length && pts[idx[h.symbol]][0] <= t + 86400000 / 2) last[h.symbol] = pts[idx[h.symbol]++][1];
                if (!isNum(last[h.symbol])) { ok = false; break; }
                v += last[h.symbol] * h.qty;
            }
            if (ok) basket.push([t, v]);
        }
        if (basket.length < 2) return null;
        const b0 = basket[0][1], n0 = nifty.find((p) => p[0] >= basket[0][0])?.[1] ?? nifty[0][1];
        return [
            { name: "Your holdings", color: "rgb(var(--accent))", points: basket.map(([t, v]) => [t, (v / b0 - 1) * 100]) },
            { name: "NIFTY 50", color: "rgb(var(--muted))", dashed: true, points: nifty.filter((p) => p[0] >= start).map(([t, v]) => [t, (v / n0 - 1) * 100]) },
        ];
    }, [nifty, hist, holdings]);

    const you = series?.[0].points.at(-1)[1], idx = series?.[1].points.at(-1)[1];
    return (
        <Card className="p-5 min-w-0">
            <CardHead title="Your holdings vs NIFTY 50" right={<Segmented size="sm" options={Object.keys(PERIODS)} value={period} onChange={setPeriod} />} />
            {series ? (
                <>
                    <div className="flex flex-wrap gap-x-6 gap-y-1 mb-2 text-sm">
                        <span className="flex items-center gap-2"><span className="w-3 h-[2px] bg-accent rounded" />You <b className={cx("tnum font-medium", tone(you))}>{pct(you)}</b></span>
                        <span className="flex items-center gap-2"><span className="w-3 h-0 border-t-2 border-dashed border-muted" />NIFTY 50 <b className={cx("tnum font-medium", tone(idx))}>{pct(idx)}</b></span>
                        {isNum(you) && isNum(idx) && (
                            <Pill kind={you >= idx ? "up" : "down"} className="ml-auto">{you >= idx ? "Beating" : "Trailing"} the index by {Math.abs(you - idx).toFixed(1)} pts</Pill>
                        )}
                    </div>
                    <LineChart series={series} height={230} zeroLine format={(v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}%`} />
                    <p className="text-xs text-muted mt-1">How your current holdings would have moved over this period, compared with the index.</p>
                </>
            ) : nifty && holdings.every((h) => hist[h.symbol]) ? (
                <div className="h-[230px] grid place-items-center text-sm text-muted text-center px-6">Price history isn't available from NSE right now. Try another period.</div>
            ) : (
                <Skeleton className="h-[230px]" />
            )}
        </Card>
    );
}

const SORTS = { "P&L": (a, b) => (b.pnl ?? -1e18) - (a.pnl ?? -1e18), Value: (a, b) => (b.value ?? b.invested) - (a.value ?? a.invested), "A–Z": (a, b) => a.symbol.localeCompare(b.symbol) };

function Holdings({ holdings, onBuy, onSell }) {
    const [sort, setSort] = useState("Value");
    const navigate = useNavigate();
    const rows = [...holdings].sort(SORTS[sort]);
    return (
        <Card className="p-5 min-w-0">
            <CardHead title={`Holdings · ${holdings.length}`} right={<Segmented size="sm" options={Object.keys(SORTS)} value={sort} onChange={setSort} />} />
            <div className="overflow-x-auto -mx-1">
                <table className="w-full text-sm min-w-[720px]">
                    <thead>
                        <tr>
                            {["Stock", "Qty · Avg", "Price", "Value", "P&L", ""].map((h, i) => (
                                <th key={i} className={cx("label font-medium pb-2 px-1 text-left", i > 0 && i < 5 && "text-right")}>{h}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((h) => (
                            <tr key={h.symbol} className="border-t border-line">
                                <td className="py-3 px-1">
                                    <button type="button" onClick={() => navigate(`/dashboard/stockView/${h.symbol}`)} className="flex items-center gap-2.5 text-left group">
                                        <Logo text={h.name} size={32} />
                                        <span className="min-w-0">
                                            <span className="block font-semibold group-hover:text-accent">{h.symbol}</span>
                                            <span className="block text-xs text-muted truncate max-w-[200px]">{h.sector}</span>
                                        </span>
                                    </button>
                                </td>
                                <td className="px-1 text-right tnum">
                                    <div>{h.qty}</div>
                                    <div className="text-xs text-muted">@ {inr(h.avg)}</div>
                                </td>
                                <td className="px-1 text-right tnum">
                                    <div>{h.ltp != null ? inr(h.ltp) : <Skeleton className="w-16 h-4 ml-auto" />}</div>
                                    <div className={cx("text-xs", tone(h.quote?.pChange))}>{h.quote ? pct(h.quote.pChange) : ""}</div>
                                </td>
                                <td className="px-1 text-right tnum font-medium">{h.value != null ? inr(h.value) : "—"}</td>
                                <td className={cx("px-1 text-right tnum", tone(h.pnl))}>
                                    <div className="font-medium">{h.pnl != null ? inr(h.pnl, { sign: true }) : "—"}</div>
                                    <div className="text-xs">{h.pnlPct != null ? pct(h.pnlPct) : ""}</div>
                                </td>
                                <td className="px-1 text-right whitespace-nowrap">
                                    <span className="inline-flex gap-1.5">
                                        <Button kind="ghost" size="sm" disabled={!h.ltp} onClick={() => onBuy(h.symbol, h.ltp)}>Buy</Button>
                                        <Button kind="ghost" size="sm" disabled={!h.quote} onClick={() => onSell(h)}>Sell</Button>
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}

const STARTERS = ["RELIANCE", "TCS", "HDFCBANK"];

function StarterPicks({ onBuy }) {
    const { data } = useMarket();
    const navigate = useNavigate();
    const quotes = Object.fromEntries((data?.nifty50 || []).map((r) => [r.symbol, r]));
    return (
        <Card className="p-6">
            <Empty icon={<RiStockLine />} title="Your portfolio is empty"
                action={<Button kind="ghost" onClick={() => navigate("/dashboard/tradeCenter")}>Browse all stocks</Button>}>
                Start with a large, stable company. These three are among India's biggest by market value.
            </Empty>
            <div className="grid sm:grid-cols-3 gap-3 max-w-[820px] mx-auto">
                {STARTERS.map((s) => {
                    const q = quotes[s];
                    return (
                        <div key={s} className="rounded-xl border border-line p-4 flex flex-col gap-3">
                            <div className="flex items-center gap-2.5">
                                <Logo text={companyName(s)} />
                                <div className="min-w-0">
                                    <div className="font-semibold text-sm">{s}</div>
                                    <div className="text-xs text-muted truncate">{companyName(s)}</div>
                                </div>
                            </div>
                            <div className="flex items-end justify-between">
                                <div className="tnum">
                                    <div className="text-[17px] font-medium">{q ? inr(q.lastPrice) : <Skeleton className="w-20 h-5" />}</div>
                                    <div className={cx("text-xs", tone(q?.pChange))}>{q ? pct(q.pChange) : ""}</div>
                                </div>
                                <Button kind="buy" size="sm" disabled={!q} onClick={() => onBuy(s, q.lastPrice)}>Buy</Button>
                            </div>
                        </div>
                    );
                })}
            </div>
        </Card>
    );
}

export default function Portfolio() {
    const { holdings, totals, loading, updatedAt } = usePortfolio({ snapshot: true });
    const { openBuy, openSell, modals } = useTradeModals();
    return (
        <Page>
            <PageHeader title="Portfolio" subtitle={updatedAt ? `Live NSE prices · updated ${new Date(updatedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : "Live NSE prices"} />
            <OpenOrders />
            <Summary totals={totals} loading={loading && holdings.length > 0} />
            {holdings.length === 0 ? (
                <StarterPicks onBuy={openBuy} />
            ) : (
                <>
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.5fr] items-start">
                        <Sectors holdings={holdings} loading={loading} />
                        <VsNifty holdings={holdings} />
                    </div>
                    <Holdings holdings={holdings} onBuy={openBuy} onSell={openSell} />
                </>
            )}
            <TaxCard />
            {modals}
        </Page>
    );
}
