// US stock page: price in $ and ₹, dollar chart, key numbers, company facts and news (Finnhub).
import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { FiStar, FiExternalLink } from "react-icons/fi";
import { fetchUsProfile, useQuotes } from "../../../api/market";
import { addToList, removeFromList } from "../../../api/me";
import { Page, Card, CardHead, Label, Logo, Button, Pill, Skeleton, cx } from "../../ui";
import { inr, pct, tone, isNum } from "../../../utils/format";
import PriceChart from "./PriceChart";
import AiExplainCard from "./AiExplainCard";
import { OrderPanel } from "./StockView";

const usd = (n) => (isNum(n) ? `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—");
// Finnhub gives market cap in millions of dollars
const capText = (m) => (!isNum(m) ? "—" : m >= 1e6 ? `$${(m / 1e6).toFixed(2)}T` : m >= 1e3 ? `$${(m / 1e3).toFixed(1)}B` : `$${m.toFixed(0)}M`);
const exchangeName = (e) => (!e ? "US" : /nasdaq/i.test(e) ? "NASDAQ" : /new york|nyse/i.test(e) ? "NYSE" : e);
const num = (n, d = 2, suffix = "") => (isNum(n) ? `${n.toFixed(d)}${suffix}` : "—");

export default function UsStockView() {
    const { symbol: raw } = useParams();
    const symbol = String(raw).toUpperCase();
    const ticker = symbol.replace(".US", "");
    const { user } = useSelector((s) => s.profile);
    const [data, setData] = useState(null);
    const [err, setErr] = useState(null);
    const { quotes } = useQuotes([symbol], { poll: 60_000 });
    useEffect(() => {
        setData(null);
        fetchUsProfile(symbol).then(setData).catch((e) => setErr(e.message));
        document.title = `${ticker} · StockVoyager`;
        return () => { document.title = "StockVoyager"; };
    }, [symbol, ticker]);

    const q = quotes[symbol] || data?.quote;
    const pos = (user?.portfolio || []).find((s) => s.stockSymbol === symbol && s.quantity > 0);
    const holding = pos ? { ...pos, avg: pos.buy_cost / pos.quantity } : null;
    const inList = (user?.watchList || []).includes(symbol);
    const watch = () => (inList ? removeFromList("default", symbol) : addToList("default", symbol)).catch(() => {});

    if (err && !q) return <Page><Card className="p-8 text-center"><div className="text-lg font-medium">Couldn't load {ticker}</div><p className="text-muted mt-1">{err}</p></Card></Page>;
    if (!q) return <Page><Skeleton className="h-36" /><Skeleton className="h-[380px]" /></Page>;
    const p = data?.profile || {};
    const m = data?.metrics || {};
    const name = p.name || q.name || ticker;

    return (
        <Page>
            <Card className="p-5 md:p-6">
                <div className="flex flex-wrap items-start gap-4">
                    <Logo text={name} size={48} />
                    <div className="min-w-0 flex-1">
                        <h1 className="text-[22px] font-semibold tracking-[-0.02em] leading-tight">{name}</h1>
                        <div className="text-sm text-muted flex flex-wrap gap-x-2">
                            <span>{exchangeName(p.exchange)}: {ticker}</span>
                            {p.finnhubIndustry && <><span>·</span><span>{p.finnhubIndustry}</span></>}
                            <span>·</span><Pill kind="blue">US stock</Pill>
                        </div>
                    </div>
                    <Button kind="ghost" size="sm" onClick={watch}><FiStar className={inList ? "fill-current text-gold" : ""} />{inList ? "In watchlist" : "Watch"}</Button>
                </div>
                <div className="flex flex-wrap items-end gap-x-4 gap-y-1 mt-4">
                    <span className="tnum text-[34px] font-medium tracking-[-0.03em] leading-none">{usd(q.usd)}</span>
                    <span className={cx("tnum text-lg font-medium", tone(q.pChange))}>{isNum(q.usdChange) ? `${q.usdChange > 0 ? "+" : ""}${q.usdChange.toFixed(2)}` : ""} ({pct(q.pChange)})</span>
                </div>
                <div className="text-sm text-muted mt-1 tnum">≈ {inr(q.lastPrice)} at ₹{q.fx?.toFixed(2)} per dollar</div>
            </Card>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
                <div className="flex flex-col gap-5 min-w-0">
                    <Card className="p-5 md:p-6"><PriceChart symbol={symbol} prevClose={q.usdPrevClose} currency="USD" /></Card>
                    <AiExplainCard symbol={symbol} key={symbol} />
                    <Card className="p-5 md:p-6">
                        <CardHead title="Key numbers" />
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-4 text-sm">
                            {[["Open", usd(q.usdOpen)], ["Prev. close", usd(q.usdPrevClose)], ["Day high", usd(q.usdHigh)], ["Day low", usd(q.usdLow)],
                              ["52-week high", usd(m["52WeekHigh"])], ["52-week low", usd(m["52WeekLow"])], ["1-year return", isNum(m["52WeekPriceReturnDaily"]) ? pct(m["52WeekPriceReturnDaily"]) : "—"], ["P/E", num(m.peTTM)],
                              ["EPS (TTM)", usd(m.epsTTM)], ["Dividend yield", num(m.dividendYieldIndicatedAnnual, 2, "%")], ["Beta", num(m.beta)], ["Market cap", capText(p.marketCapitalization)]].map(([k, v]) => (
                                <div key={k}><Label>{k}</Label><div className="tnum font-medium mt-1">{v}</div></div>
                            ))}
                        </div>
                        <p className="text-[12px] text-muted mt-4">Beta above 1 means the stock usually moves more than the US market; below 1, less.</p>
                    </Card>
                    <Card className="p-5 md:p-6">
                        <CardHead title="News" right={<span className="text-xs text-muted">last 10 days</span>} />
                        {!data ? <Skeleton className="h-24" /> : data.news.length === 0 ? <p className="text-sm text-muted">No recent news.</p> : (
                            <ul className="divide-y divide-line">
                                {data.news.map((n) => (
                                    <li key={n.url}>
                                        <a href={n.url} target="_blank" rel="noreferrer" className="flex gap-3 py-3 group">
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-sm font-medium group-hover:text-accent">{n.title}</span>
                                                <span className="block text-xs text-muted mt-0.5">{n.source} · {new Date(n.time * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                                            </span>
                                            <FiExternalLink className="text-muted shrink-0 mt-1" />
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                </div>
                <div className="flex flex-col gap-5 lg:sticky lg:top-20">
                    <OrderPanel symbol={symbol} price={q.lastPrice} holding={holding} />
                    <Card className="p-5 text-[13px] text-muted leading-relaxed">
                        <div className="font-semibold text-ink text-sm mb-1">Buying US stocks from India</div>
                        You pay in rupees, converted to dollars. When you sell, the money comes back in rupees at that day's rate, so a falling rupee adds to your return and a rising rupee cuts it. Real platforms charge about 0.5% for the currency conversion.
                    </Card>
                </div>
            </div>
        </Page>
    );
}
