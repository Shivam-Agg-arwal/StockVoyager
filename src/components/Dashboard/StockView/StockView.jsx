// Stock page (S1–S6 + notes): live header, chart, sticky order panel, position, every key stat,
// strengths & watch-outs from NSE data, results, shareholding, about, news, most traded on StockVoyager.
import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import axios from "axios";
import { FiStar, FiBell, FiExternalLink, FiTrendingUp, FiAlertTriangle } from "react-icons/fi";
import { PY_URL, useQuotes, useMarket, marketClock } from "../../../api/market";
import { addToList, removeFromList, addAlert } from "../../../api/me";
import { companyName as nameOf } from "../../../utils/stocks";
import { inr, inrShort, pct, tone, isNum, num } from "../../../utils/format";
import { Page, Card, CardHead, Label, Segmented, Logo, Button, Pill, Skeleton, Progress, cx } from "../../ui";
import { useOrderCalc, ClosedNote, ChargesRows, SaleTax } from "./OrderSheet";
import { Row } from "./TradeSheet";
import { placeOrder } from "../../../api/trade";
import PriceChart from "./PriceChart";
import { ETF_BY } from "../../../data/etfs";
import AiExplainCard from "./AiExplainCard";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";
const crore = (lakhs) => (isNum(lakhs) ? `₹${(lakhs / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })} Cr` : "—");

function useProfile(symbol) {
    const [state, set] = useState({ data: null, error: null });
    useEffect(() => {
        let alive = true;
        set({ data: null, error: null });
        fetch(`${PY_URL}/market/stock/${symbol}/profile`).then(async (r) => {
            const d = await r.json();
            if (!alive) return;
            if (!r.ok) set({ data: null, error: d.error || "No data" }); else set({ data: d, error: null });
        }).catch(() => alive && set({ data: null, error: "Market data is unavailable right now." }));
        return () => { alive = false; };
    }, [symbol]);
    return state;
}

/* ---------- S1 header ---------- */
function Header({ symbol, p, live, inList, onWatch }) {
    const { data: m } = useMarket({ poll: 0 });
    const clock = marketClock(m?.holidays || []);
    const price = live?.lastPrice ?? p.lastPrice, change = live?.change ?? p.change, pch = live?.pChange ?? p.pChange;
    return (
        <Card className="p-5 md:p-6">
            <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
                <Logo text={p.companyName || symbol} size={48} />
                <div className="min-w-0 flex-1 basis-[220px]">
                    <h1 className="text-[20px] md:text-[24px] font-medium tracking-[-0.025em] leading-tight">{p.companyName || nameOf(symbol)}</h1>
                    <div className="text-sm text-muted mt-0.5 flex flex-wrap gap-x-2">
                        <span>NSE: {symbol}</span><span>·</span><span>{p.industry || "—"}</span>{p.index && <><span>·</span><span>{p.index}</span></>}
                    </div>
                </div>
                <Button kind={inList ? "ghost" : "ghost"} size="sm" onClick={onWatch} aria-pressed={inList}>
                    <FiStar className={inList ? "text-gold fill-current" : ""} /> {inList ? "In watchlist" : "Add to watchlist"}
                </Button>
            </div>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-1 mt-5">
                <span className="tnum text-[36px] md:text-[42px] leading-none font-medium tracking-[-0.04em]">{inr(price)}</span>
                <span className={cx("tnum text-lg font-medium", tone(change))}>{inr(change, { sign: true }).replace("₹", "")} ({pct(pch)})</span>
                <span className={cx("inline-flex items-center gap-1.5 text-xs font-medium rounded-full px-2.5 py-1", clock.open ? "bg-upsoft text-up" : "bg-sunken text-muted")}>
                    <span className={cx("w-1.5 h-1.5 rounded-full", clock.open ? "bg-up animate-pulseDot" : "bg-faint")} />{clock.open ? "Live" : "Market closed · last price"}
                </span>
            </div>
        </Card>
    );
}

/* ---------- S2 order panel ---------- */
export function OrderPanel({ symbol, price, holding }) {
    const navigate = useNavigate();
    const [side, setSide] = useState("Buy");
    const [qty, setQty] = useState(1);
    const [busy, setBusy] = useState(false);
    const q = Math.floor(Number(qty)) || 0;
    const c = useOrderCalc({ side, symbol, price, holding: holding?.quantity || 0, avg: holding?.avg || 0, qty: q });
    useEffect(() => { setQty(1); }, [side, symbol]);

    const place = async () => {
        if (!c.valid) return;
        setBusy(true);
        try {
            const r = await placeOrder(side, symbol, q);
            setQty(1);
            if (side === "Buy" && !r.queued && !holding) navigate("/dashboard/portfolio");
        } catch (e) { /* toast shown */ }
        setBusy(false);
    };

    return (
        <Card className="p-5">
            <div role="tablist" className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-sunken">
                {["Buy", "Sell"].map((s) => (
                    <button key={s} role="tab" aria-selected={side === s} type="button" onClick={() => setSide(s)} disabled={s === "Sell" && !holding}
                        className={cx("h-9 rounded-lg text-sm font-semibold transition disabled:opacity-40",
                            side === s ? (s === "Buy" ? "bg-gradient-to-b from-[#28b48c] to-[#1a8d6c] text-white" : "bg-gradient-to-b from-[#ef5a5e] to-[#d8393d] text-white") : "text-muted hover:text-ink")}>
                        {s}
                    </button>
                ))}
            </div>
            {c.closed && <div className="mt-4"><ClosedNote market={c.market} us={c.us} /></div>}
            <div className="mt-4">
                <div className="flex justify-between text-sm"><label htmlFor="op-qty" className="text-muted">Quantity</label><span className="text-xs text-muted">{side === "Buy" ? `Up to ${c.max.toLocaleString("en-IN")}` : `You can sell ${c.max}${c.promised ? ` (${c.promised} pending)` : ""}`}</span></div>
                <div className="flex items-center gap-2 mt-1.5">
                    <button type="button" onClick={() => setQty(Math.max(1, q - 1))} aria-label="One less" className="w-10 h-10 rounded-lg border border-line text-lg hover:bg-sunken">−</button>
                    <input id="op-qty" type="number" inputMode="numeric" min={1} max={c.max} value={qty} onChange={(e) => setQty(e.target.value)}
                        className="tnum flex-1 min-w-0 h-10 rounded-lg border border-line bg-sunken/60 text-center font-semibold outline-none focus:border-accent/40 focus:bg-surface" />
                    <button type="button" onClick={() => setQty(Math.min(Math.max(1, c.max), q + 1))} aria-label="One more" className="w-10 h-10 rounded-lg border border-line text-lg hover:bg-sunken">+</button>
                </div>
                <div className="flex gap-1.5 mt-2">
                    {(side === "Buy" ? [1, 5, 10, 25] : [0.25, 0.5, 1]).map((v) => (
                        <button key={v} type="button" onClick={() => setQty(side === "Buy" ? Math.max(1, Math.min(c.max, v)) : Math.max(1, Math.floor(c.max * v)))}
                            className="h-7 px-2.5 rounded-full text-xs border border-line text-muted hover:text-ink">{side === "Buy" ? v : v === 1 ? "All" : `${v * 100}%`}</button>
                    ))}
                </div>
                {!c.valid && q > c.max && c.max > 0 && <p className="text-xs text-down mt-2">You can {side === "Buy" ? "buy" : "sell"} up to {c.max.toLocaleString("en-IN")}.</p>}
            </div>
            <div className="mt-4 pt-2 border-t border-line text-sm tnum">
                <Row label={c.closed ? "Last price" : "Price"}>{inr(price)}</Row>
                <Row label="Order value">{inr(c.value)}</Row>
                <ChargesRows side={side} ch={c.ch} chargesOn={c.chargesOn} />
                <Row label={side === "Buy" ? "You pay" : "You get"} strong>{inr(Math.max(0, c.total))}</Row>
                {side === "Buy"
                    ? <Row label="Free cash after">{inr(c.free - (c.valid ? c.total : 0))}</Row>
                    : c.pnl != null && <Row label="Profit / loss"><span className={tone(c.pnl)}>{inr(c.pnl, { sign: true })}</span></Row>}
                {side === "Sell" && c.valid && <SaleTax symbol={symbol} qty={q} total={c.total} />}
            </div>
            <Button kind={side === "Buy" ? "buy" : "sell"} size="lg" className="w-full mt-4" disabled={!c.valid || busy || !price} onClick={place}>
                {busy ? "Placing…" : c.closed ? `Place ${side.toLowerCase()} order · ${q || ""}` : `${side} ${q || ""} ${q === 1 ? "share" : "shares"}`}
            </Button>
            {side === "Buy" && c.max === 0 && price > 0 && <p className="text-xs text-down mt-2">Not enough free cash for one share.</p>}
            <p className="text-[11px] text-muted text-center mt-3">Virtual money · no real order is placed</p>
        </Card>
    );
}

// ETFs get a plain explanation of what one unit holds.
function EtfNote({ etf }) {
    return (
        <Card className="p-5 md:p-6">
            <div className="flex flex-wrap items-center gap-2 mb-2"><Pill kind="blue">{etf.kind} ETF</Pill><span className="text-sm text-muted">Tracks {etf.tracks}</span></div>
            <p className="text-sm leading-relaxed max-w-[70ch]">
                An ETF (exchange-traded fund) is a basket you buy like one share. Its price follows what it tracks, so you don't have to pick single companies.
                It also charges a small yearly fee (the expense ratio), taken out of its price, not from your wallet.
            </p>
        </Card>
    );
}

/* ---------- S5 position ---------- */
function Position({ holding, price }) {
    if (!holding) return null;
    const value = holding.quantity * price, pnl = value - holding.buy_cost;
    return (
        <Card className="p-5">
            <CardHead title="Your position" />
            <div className="grid grid-cols-2 gap-3 text-sm tnum">
                <div><Label>Shares</Label><div className="font-medium mt-0.5">{holding.quantity}</div></div>
                <div><Label>Average</Label><div className="font-medium mt-0.5">{inr(holding.avg)}</div></div>
                <div><Label>Value</Label><div className="font-medium mt-0.5">{inr(value)}</div></div>
                <div><Label>P&amp;L</Label><div className={cx("font-medium mt-0.5", tone(pnl))}>{inr(pnl, { sign: true })} <span className="text-xs">({pct((pnl / holding.buy_cost) * 100)})</span></div></div>
            </div>
        </Card>
    );
}

function AlertBox({ symbol, price, existing }) {
    const [t, setT] = useState(existing ? String(existing.target) : price ? String(Math.round(price * 1.05)) : "");
    const target = Number(t), dir = price && target < price ? "below" : "above";
    return (
        <Card className="p-5">
            <CardHead title="Price alert" right={existing && !existing.triggeredAt && <Pill kind="gold">{existing.direction === "above" ? "↑" : "↓"} {inr(existing.target, { decimals: 0 })}</Pill>} />
            <div className="flex gap-2">
                <label htmlFor="sp-alert" className="sr-only">Alert price</label>
                <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted text-sm">₹</span>
                    <input id="sp-alert" type="number" value={t} onChange={(e) => setT(e.target.value)} className="tnum h-10 w-full pl-7 pr-2 rounded-lg border border-line bg-surface outline-none focus:border-accent/40" />
                </div>
                <Button kind="ghost" onClick={() => target > 0 && addAlert(symbol, target, dir).catch(() => {})} disabled={!(target > 0)}><FiBell /> Set</Button>
            </div>
            <p className="text-xs text-muted mt-2">Pops up when the price goes {dir} {target > 0 ? inr(target, { decimals: 0 }) : "your target"} while the app is open.</p>
        </Card>
    );
}

/* ---------- S4 key stats (keeps every earlier field) ---------- */
function KeyStats({ p, live }) {
    const price = live?.lastPrice ?? p.lastPrice;
    const pos = isNum(p.weekHigh) && isNum(p.weekLow) && p.weekHigh > p.weekLow ? ((price - p.weekLow) / (p.weekHigh - p.weekLow)) * 100 : null;
    const dayPos = isNum(p.dayHigh) && isNum(p.dayLow) && p.dayHigh > p.dayLow ? ((price - p.dayLow) / (p.dayHigh - p.dayLow)) * 100 : null;
    const Range = ({ label, lo, hi, at }) => (
        <div>
            <div className="flex justify-between text-xs text-muted mb-1.5"><span>{label} low</span><span>{label} high</span></div>
            <div className="relative h-1.5 rounded-full bg-gradient-to-r from-downsoft via-sunken to-upsoft">
                {at != null && <span className="absolute -top-1 w-3.5 h-3.5 rounded-full bg-ink border-2 border-surface shadow" style={{ left: `calc(${Math.max(0, Math.min(100, at))}% - 7px)` }} />}
            </div>
            <div className="flex justify-between text-sm tnum mt-1.5"><span>{inr(lo)}</span><span>{inr(hi)}</span></div>
        </div>
    );
    const stats = [
        ["Open", inr(p.open)], ["Prev. close", inr(p.prevClose)], ["VWAP", inr(p.vwap)],
        ["Volume", isNum(p.volume) ? `${(p.volume / 1e5).toFixed(2)} L` : "—"], ["Value traded", isNum(p.valueTraded) ? inrShort(p.valueTraded) : "—"],
        ["Delivery", isNum(p.deliveryPct) ? `${p.deliveryPct.toFixed(1)}%` : "—"],
        ["Market cap", isNum(p.marketCap) ? `₹${(p.marketCap / 1e7).toLocaleString("en-IN", { maximumFractionDigits: 0 })} Cr` : "—"],
        ["Free-float cap", isNum(p.freeFloatCap) ? `₹${(p.freeFloatCap / 1e7).toLocaleString("en-IN", { maximumFractionDigits: 0 })} Cr` : "—"],
        ["P/E", isNum(p.pe) ? num(p.pe) : "—"], ["Sector P/E", isNum(p.sectorPe) ? num(p.sectorPe) : "—"],
        ["Face value", isNum(p.faceValue) ? inr(p.faceValue, { decimals: 0 }) : "—"],
        ["Issued shares", isNum(p.issuedSize) ? `${(p.issuedSize / 1e7).toFixed(2)} Cr` : "—"],
        ["Industry", p.industry || "—"], ["Sector", p.sector || "—"], ["Listed since", p.listingDate || "—"], ["ISIN", p.isin || "—"],
    ];
    return (
        <Card className="p-5 md:p-6">
            <CardHead title="Key stats" />
            <div className="grid sm:grid-cols-2 gap-6 mb-6">
                <Range label="Today's" lo={p.dayLow} hi={p.dayHigh} at={dayPos} />
                <Range label="52-week" lo={p.weekLow} hi={p.weekHigh} at={pos} />
            </div>
            <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-4">
                {stats.map(([k, v]) => (
                    <div key={k} className="min-w-0">
                        <dt className="label">{k}</dt>
                        <dd className="tnum text-[15px] font-medium mt-1 truncate" title={String(v)}>{v}</dd>
                    </div>
                ))}
            </dl>
        </Card>
    );
}

/* ---------- strengths / watch-outs ---------- */
function Insights({ ins, returns }) {
    return (
        <Card className="p-5 md:p-6">
            <CardHead title="Strengths & watch-outs" right={isNum(returns?.["1Y"]) && <span className="text-xs text-muted tnum">1Y: <b className={cx("font-medium", tone(returns["1Y"]))}>{pct(returns["1Y"])}</b> · NIFTY <b className={cx("font-medium", tone(returns.nifty1Y))}>{pct(returns.nifty1Y)}</b></span>} />
            <div className="grid md:grid-cols-2 gap-5">
                {[["Strengths", ins.strengths, "up", <FiTrendingUp key="i" />], ["Watch-outs", ins.watchouts, "down", <FiAlertTriangle key="i" />]].map(([title, list, k, icon]) => (
                    <div key={title}>
                        <div className={cx("flex items-center gap-2 text-sm font-semibold mb-2", k === "up" ? "text-up" : "text-down")}>{icon}{title} <span className="text-muted font-normal">· {list.length}</span></div>
                        {list.length === 0 && <p className="text-sm text-muted">Nothing notable from the data right now.</p>}
                        <ul className="space-y-2.5">
                            {list.map((x) => (
                                <li key={x.title} className={cx("rounded-xl p-3 border", k === "up" ? "bg-upsoft/50 border-up/15" : "bg-downsoft/50 border-down/15")}>
                                    <div className="text-sm font-medium">{x.title}</div>
                                    <div className="text-[13px] text-muted mt-0.5 leading-relaxed">{x.detail}</div>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
            <p className="text-[11px] text-muted mt-4">Worked out from NSE prices, results and shareholding. A learning aid, not investment advice.</p>
        </Card>
    );
}

/* ---------- results, shareholding, actions ---------- */
function Fundamentals({ results, shareholding, actions }) {
    const [metric, setMetric] = useState("Revenue");
    const key = metric === "Revenue" ? "income" : "profit";
    const rows = results.filter((r) => isNum(r[key]));
    const max = Math.max(1, ...rows.map((r) => Math.abs(r[key])));
    return (
        <Card className="p-5 md:p-6">
            <CardHead title="Quarterly results" right={<Segmented size="sm" options={["Revenue", "Profit"]} value={metric} onChange={setMetric} />} />
            {rows.length ? (
                <div className="flex items-end gap-2 h-40">
                    {rows.map((r) => (
                        <div key={r.period} className="flex-1 flex flex-col items-center justify-end gap-1.5 min-w-0 h-full" title={`${r.period}: ${crore(r[key])}`}>
                            <span className="text-[11px] tnum text-muted">{Math.abs(r[key]) >= 1e7 ? `${(r[key] / 1e7).toFixed(2)}L` : (r[key] / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}</span>
                            <div className={cx("w-full max-w-[44px] rounded-t-md", key === "profit" && r[key] < 0 ? "bg-down" : "bg-accent")} style={{ height: `${(Math.abs(r[key]) / max) * 75}%` }} />
                            <span className="text-[11px] text-muted whitespace-nowrap">{r.period.replace(/^\d+ /, "")}</span>
                        </div>
                    ))}
                </div>
            ) : <p className="text-sm text-muted">NSE has no recent results for this company.</p>}
            {rows[0]?.consolidated && <p className="text-[11px] text-muted mt-2">{rows[0].consolidated} figures in ₹ crore (L = lakh crore).</p>}

            <div className="grid sm:grid-cols-2 gap-6 mt-6 pt-5 border-t border-line">
                <div>
                    <div className="text-sm font-semibold mb-3">Promoter holding</div>
                    {shareholding.length ? shareholding.slice(-4).map((s) => (
                        <div key={s.date} className="flex items-center gap-3 text-sm mb-2">
                            <span className="w-20 text-muted text-xs">{s.date.slice(3)}</span>
                            <Progress value={s.promoter} className="flex-1" />
                            <span className="tnum w-14 text-right">{s.promoter?.toFixed(2)}%</span>
                        </div>
                    )) : <p className="text-sm text-muted">Not available.</p>}
                </div>
                <div>
                    <div className="text-sm font-semibold mb-3">Dividends &amp; corporate actions</div>
                    {actions.length ? (
                        <ul className="text-sm space-y-1.5">
                            {actions.slice(0, 5).map((a) => <li key={a.date + a.purpose} className="flex justify-between gap-3"><span className="truncate">{a.purpose}</span><span className="text-muted text-xs whitespace-nowrap">{a.date}</span></li>)}
                        </ul>
                    ) : <p className="text-sm text-muted">None recently.</p>}
                </div>
            </div>
        </Card>
    );
}

function About({ about, p }) {
    return (
        <Card className="p-5 md:p-6">
            <CardHead title="About the company" />
            <div className="flex gap-4">
                {about?.image && <img src={about.image} alt="" className="hidden sm:block w-20 h-20 object-contain rounded-xl bg-white border border-line p-1.5 shrink-0" />}
                <div className="min-w-0">
                    <p className="text-[15px] leading-relaxed text-ink/90">{about?.text || `${p.companyName} is listed on the NSE in the ${p.industry || "—"} industry.`}</p>
                    {about?.url && <a href={about.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-accent mt-2 hover:underline">From Wikipedia <FiExternalLink /></a>}
                </div>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-4">
                {[p.macro, p.sector, p.industry, p.index].filter(Boolean).map((t) => <Pill key={t} kind="grey" className="normal-case tracking-normal text-[11px]">{t}</Pill>)}
            </div>
        </Card>
    );
}

function NewsCard({ news, announcements, meetings }) {
    const [tab, setTab] = useState("News");
    const ago = (d) => {
        const m = (Date.now() - new Date(d).getTime()) / 60000;
        return m < 60 ? `${Math.max(1, Math.round(m))}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
    };
    return (
        <Card className="p-5 md:p-6">
            <CardHead title="What's happening" right={<Segmented size="sm" options={["News", "Exchange filings"]} value={tab} onChange={setTab} />} />
            {tab === "News" ? (
                news.length ? (
                    <ul className="divide-y divide-line">
                        {news.map((n) => (
                            <li key={n.link}>
                                <a href={n.link} target="_blank" rel="noreferrer" className="block py-3 group">
                                    <div className="text-[15px] leading-snug group-hover:text-accent">{n.title}</div>
                                    <div className="text-xs text-muted mt-1">{n.source} · {ago(n.date)}</div>
                                </a>
                            </li>
                        ))}
                    </ul>
                ) : <p className="text-sm text-muted">No recent headlines found.</p>
            ) : (
                <ul className="divide-y divide-line">
                    {meetings.slice(0, 1).map((m) => <li key={m.date} className="py-3"><div className="text-[15px] leading-snug">{m.purpose}</div><div className="text-xs text-muted mt-1">Board meeting · {m.date}</div></li>)}
                    {announcements.map((a) => <li key={a.date + a.subject} className="py-3"><div className="text-[15px]">{a.subject}</div><div className="text-xs text-muted mt-1">NSE filing · {a.date}</div></li>)}
                </ul>
            )}
            <p className="text-[11px] text-muted mt-3">Headlines via Google News; filings from NSE.</p>
        </Card>
    );
}

/* ---------- people also watch → most traded on StockVoyager ---------- */
function MostTraded({ current }) {
    const navigate = useNavigate();
    const [rows, setRows] = useState(null);
    const { data: m } = useMarket({ poll: 0 });
    useEffect(() => { axios.get(`${API}/api/v1/me/mostTraded?days=7&limit=6`).then((r) => setRows(r.data.data || [])).catch(() => setRows([])); }, []);
    const fromApp = (rows || []).filter((r) => r.symbol !== current).slice(0, 5);
    const fallback = fromApp.length < 3;
    const list = fallback ? (m?.mostActive || []).filter((r) => r.symbol !== current).slice(0, 5).map((r) => ({ symbol: r.symbol })) : fromApp;
    const { quotes } = useQuotes(list.map((r) => r.symbol));
    return (
        <Card className="p-5">
            <CardHead title={fallback ? "Most traded on NSE today" : "Most traded on StockVoyager"} right={!fallback && <span className="text-xs text-muted">last 7 days</span>} />
            {rows == null && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 my-1.5" />)}
            {list.map((r, i) => {
                const q = quotes[r.symbol];
                return (
                    <button key={r.symbol} type="button" onClick={() => navigate(`/dashboard/stockView/${r.symbol}`)}
                        className="w-full flex items-center gap-3 py-2.5 border-t border-line first:border-t-0 text-left hover:bg-soft/30 -mx-2 px-2 rounded-lg">
                        <span className="w-4 text-xs text-muted tnum">{i + 1}</span>
                        <Logo text={nameOf(r.symbol)} size={28} />
                        <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold">{r.symbol}</div>
                            <div className="text-xs text-muted truncate">{!fallback ? `${r.traders} ${r.traders === 1 ? "trader" : "traders"} · ${r.trades} ${r.trades === 1 ? "trade" : "trades"}` : nameOf(r.symbol)}</div>
                        </div>
                        <div className="text-right tnum">
                            <div className="text-sm">{q ? inr(q.lastPrice) : "—"}</div>
                            <div className={cx("text-xs", tone(q?.pChange))}>{q ? pct(q.pChange) : ""}</div>
                        </div>
                    </button>
                );
            })}
            {fallback && rows != null && <p className="text-[11px] text-muted mt-2">Not enough StockVoyager trades this week yet, so this shows NSE's most active stocks.</p>}
        </Card>
    );
}

export default function StockView() {
    const { symbol: raw } = useParams();
    const symbol = String(raw).toUpperCase();
    const { user } = useSelector((s) => s.profile);
    const { data, error } = useProfile(symbol);
    const { quotes } = useQuotes([symbol], { poll: 30_000 });
    const live = quotes[symbol];
    const inList = (user?.watchList || []).includes(symbol);
    const pos = (user?.portfolio || []).find((s) => s.stockSymbol === symbol && s.quantity > 0);
    const holding = pos ? { ...pos, avg: pos.buy_cost / pos.quantity } : null;
    const alert = (user?.priceAlerts || []).find((a) => a.symbol === symbol);
    useEffect(() => { document.title = `${symbol} · StockVoyager`; return () => { document.title = "StockVoyager"; }; }, [symbol]);

    const watch = () => (inList ? removeFromList("default", symbol) : addToList("default", symbol)).catch(() => {});

    if (error) {
        return <Page><Card className="p-8 text-center"><div className="text-lg font-medium">Couldn't load {symbol}</div><p className="text-muted mt-1">{error}</p></Card></Page>;
    }
    if (!data) {
        return (
            <Page>
                <Skeleton className="h-36" />
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]"><Skeleton className="h-[380px]" /><Skeleton className="h-[380px]" /></div>
            </Page>
        );
    }
    const p = data.quote;
    const price = live?.lastPrice ?? p.lastPrice;

    return (
        <Page>
            <Header symbol={symbol} p={p} live={live} inList={inList} onWatch={watch} />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
                <div className="flex flex-col gap-5 min-w-0">
                    {ETF_BY.get(symbol) && <EtfNote etf={ETF_BY.get(symbol)} />}
                    <Card className="p-5 md:p-6"><PriceChart symbol={symbol} prevClose={p.prevClose} /></Card>
                    <AiExplainCard symbol={symbol} key={symbol} />
                    <KeyStats p={p} live={live} />
                    <Insights ins={data.insights} returns={data.returns} />
                    <Fundamentals results={data.results} shareholding={data.shareholding} actions={data.actions} />
                    <About about={data.about} p={p} />
                    <NewsCard news={data.news} announcements={data.announcements} meetings={data.meetings} />
                </div>
                <div className="flex flex-col gap-5 lg:sticky lg:top-20">
                    <OrderPanel symbol={symbol} price={price} holding={holding} />
                    <Position holding={holding} price={price} />
                    <AlertBox symbol={symbol} price={price} existing={alert} key={alert?._id || "new"} />
                    <MostTraded current={symbol} />
                </div>
            </div>
        </Page>
    );
}
