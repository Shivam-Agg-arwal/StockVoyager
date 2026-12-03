// World markets: Sensex and global indices, commodities (in $ and Indian units), and US stocks you can trade.
import React from "react";
import { useNavigate } from "react-router-dom";
import { FiGlobe } from "react-icons/fi";
import { useWorld } from "../../../api/market";
import { useOrders } from "../../../api/trade";
import { Card, CardHead, Pill, Button, Logo, Sparkline, Skeleton, Empty, cx } from "../../ui";
import { inr, pct, tone } from "../../../utils/format";

const usd = (n) => (n == null ? "—" : `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const plain = (n, d = 2) => (n == null ? "—" : Number(n).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }));
const moveColor = (p) => (p == null ? undefined : p >= 0 ? "rgb(var(--up))" : "rgb(var(--down))");
const when = (d) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", hour: "numeric", minute: "2-digit" });

export default function WorldPanel({ onBuy }) {
    const navigate = useNavigate();
    const { data, error } = useWorld();
    const { usMarket } = useOrders();

    if (error && !data) return <Card><Empty icon={<FiGlobe />} title="World markets are unavailable">The data source didn't answer. Try again in a minute.</Empty></Card>;
    if (!data) return <Card className="p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16 my-2" />)}</Card>;

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                {data.fx && <Pill kind="blue">USD/INR ₹{data.fx.rate.toFixed(2)}</Pill>}
                {data.fx && <span>ECB reference rate, {new Date(data.fx.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>}
            </div>

            <Card className="p-4 md:p-5">
                <CardHead title="Indices" right={<span className="text-xs text-muted">Today</span>} />
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                    {data.indices.map((ix) => (
                        <div key={ix.symbol} className="rounded-xl border border-line p-4 flex items-center gap-3 min-w-0">
                            <div className="min-w-0 flex-1">
                                <div className="font-semibold text-sm">{ix.name}</div>
                                <div className="text-[11px] text-muted truncate">{ix.about}</div>
                                <div className="tnum font-medium mt-1.5">{plain(ix.price)}</div>
                                <div className={cx("tnum text-xs font-medium", tone(ix.pChange))}>{ix.change != null ? `${ix.change > 0 ? "+" : ""}${plain(ix.change)} (${pct(ix.pChange)})` : "—"}</div>
                            </div>
                            <Sparkline points={ix.spark} width={96} height={40} fill stroke={moveColor(ix.pChange)} />
                        </div>
                    ))}
                </div>
            </Card>

            {data.mcx?.length > 0 && (
                <Card className="p-4 md:p-5">
                    <CardHead title="Commodities in India (MCX)" right={<span className="text-xs text-muted">Live from MCX · nearest futures contract</span>} />
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {data.mcx.map((c) => (
                            <div key={c.symbol} className="rounded-xl border border-line p-4 min-w-0">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0"><div className="font-semibold text-sm">{c.name}</div><div className="text-[11px] text-muted">{c.about}</div></div>
                                    <span className={cx("tnum text-xs font-medium", tone(c.pChange))}>{c.pChange != null ? pct(c.pChange) : ""}</span>
                                </div>
                                <div className="flex items-end justify-between gap-2 mt-2">
                                    <div>
                                        <div className="tnum font-medium">{inr(c.inr, { decimals: 0 })}</div>
                                        <div className="text-[11px] text-muted">{c.inrUnit}</div>
                                    </div>
                                    <Sparkline points={c.spark} width={80} height={30} stroke={moveColor(c.pChange)} />
                                </div>
                            </div>
                        ))}
                    </div>
                    <p className="text-[12px] text-muted mt-3">
                        MCX prices include import duty, so gold and silver cost more here than the global price converted to rupees.
                        To own them in StockVoyager, buy the{" "}
                        <button type="button" onClick={() => navigate("/dashboard/stockView/GOLDBEES")} className="text-accent hover:underline">Gold ETF</button> or{" "}
                        <button type="button" onClick={() => navigate("/dashboard/stockView/SILVERBEES")} className="text-accent hover:underline">Silver ETF</button>.
                    </p>
                </Card>
            )}

            <Card className="p-4 md:p-5">
                <CardHead title={data.mcx?.length ? "Global commodities" : "Commodities"} right={<span className="text-xs text-muted">World futures in $ · ₹ at today's rate</span>} />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {data.commodities.map((c) => (
                        <div key={c.symbol} className="rounded-xl border border-line p-4 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0"><div className="font-semibold text-sm">{c.name}</div><div className="text-[11px] text-muted">{c.about}</div></div>
                                <span className={cx("tnum text-xs font-medium", tone(c.pChange))}>{c.pChange != null ? pct(c.pChange) : ""}</span>
                            </div>
                            <div className="flex items-end justify-between gap-2 mt-2">
                                <div>
                                    <div className="tnum font-medium">{c.inr != null ? inr(c.inr, { decimals: 0 }) : "—"}</div>
                                    <div className="text-[11px] text-muted">{c.inrUnit} · {usd(c.price)}</div>
                                </div>
                                <Sparkline points={c.spark} width={80} height={30} stroke={moveColor(c.pChange)} />
                            </div>
                        </div>
                    ))}
                </div>
                {!data.mcx?.length && (
                <p className="text-[12px] text-muted mt-3">
                    Want to own gold or silver here? Buy the{" "}
                    <button type="button" onClick={() => navigate("/dashboard/stockView/GOLDBEES")} className="text-accent hover:underline">Gold ETF</button> or{" "}
                    <button type="button" onClick={() => navigate("/dashboard/stockView/SILVERBEES")} className="text-accent hover:underline">Silver ETF</button>, which trade on NSE. Indian prices also include import duty and GST, so they run a little higher than these.
                </p>
                )}
            </Card>

            <Card className="p-2 md:p-3 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-2 pb-1">
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em]">US stocks</h2>
                    {usMarket && (
                        <span className="text-xs text-muted flex items-center gap-1.5">
                            <span className={cx("w-1.5 h-1.5 rounded-full", usMarket.open ? "bg-up" : "bg-faint")} />
                            {usMarket.open ? "US market open" : `US market opens ${when(usMarket.nextOpen)} IST`}
                        </span>
                    )}
                </div>
                {!data.finnhub ? <p className="px-3 py-4 text-sm text-muted">Add FINNHUB_API_KEY to server/.env to see US prices.</p> : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm min-w-[560px]">
                            <thead>
                                <tr>{["Company", "Price ($)", "Price (₹)", "Change", ""].map((h, i) => <th key={i} className={cx("label font-medium py-2 px-3 text-left", i >= 1 && i <= 3 && "text-right")}>{h}</th>)}</tr>
                            </thead>
                            <tbody>
                                {data.us.map((r) => (
                                    <tr key={r.symbol} onClick={() => navigate(`/dashboard/stockView/${r.symbol}`)} className="border-t border-line cursor-pointer hover:bg-soft/40">
                                        <td className="py-2.5 px-3">
                                            <div className="flex items-center gap-3">
                                                <Logo text={r.name} size={32} />
                                                <div className="min-w-0"><div className="font-semibold">{r.symbol.replace(".US", "")}</div><div className="text-xs text-muted truncate max-w-[240px]">{r.name}</div></div>
                                            </div>
                                        </td>
                                        <td className="px-3 text-right tnum">{usd(r.usd)}</td>
                                        <td className="px-3 text-right tnum font-medium">{r.lastPrice != null ? inr(r.lastPrice) : "—"}</td>
                                        <td className={cx("px-3 text-right tnum font-medium", tone(r.pChange))}>{r.pChange != null ? pct(r.pChange) : ""}</td>
                                        <td className="px-3 text-right"><Button kind="primary" size="sm" disabled={!r.lastPrice} onClick={(e) => { e.stopPropagation(); onBuy(r.symbol, r.lastPrice); }}>Buy</Button></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
            <p className="text-[11px] text-muted">{data.upstox ? "Indian indices and MCX: Upstox (official exchange data). " : ""}US stock prices: Finnhub. Global indices and commodities: Yahoo Finance (unofficial, can be delayed). USD/INR: European Central Bank via Frankfurter.</p>
        </div>
    );
}
