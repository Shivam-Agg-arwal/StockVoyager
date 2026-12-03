// Buy / Sell dialog: live or queued (market closed), with the real-world charges breakdown.
import React, { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { FiClock, FiChevronDown, FiInfo } from "react-icons/fi";
import { TradeSheet, Row } from "./TradeSheet";
import { Button } from "../../ui";
import { inr, tone } from "../../../utils/format";
import { companyName } from "../../../utils/stocks";
import { computeCharges, CHARGE_HELP } from "../../../utils/charges";
import { placeOrder, useOrders, useTax, estimateSaleTax } from "../../../api/trade";

const whenText = (d) =>
    new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

// Shared order maths for the dialog and the stock page's order panel.
export function useOrderCalc({ side, symbol, price, holding = 0, avg = 0, qty }) {
    const { user } = useSelector((s) => s.profile);
    const { orders, blocked, market: nse, usMarket } = useOrders({ poll: 30_000 });
    const us = /\.US$/.test(symbol);
    const market = us ? usMarket : nse;
    const isBuy = side === "Buy";
    const chargesOn = user?.chargesOn !== false;
    const free = Math.max(0, (user?.walletBalance || 0) - (blocked || 0));
    const promised = orders.filter((o) => o.status === "pending" && o.side === "Sell" && o.stockSymbol === symbol).reduce((s, o) => s + o.quantity, 0);
    const max = useMemo(() => {
        if (!price) return 0;
        if (!isBuy) return Math.max(0, holding - promised);
        let q = Math.floor(free / (price * 1.0013));
        while (q > 0 && q * price + computeCharges("Buy", q * price, chargesOn, symbol).total > free) q--;
        return Math.max(0, q);
    }, [isBuy, holding, promised, free, price, chargesOn, symbol]);
    const valid = Number.isInteger(qty) && qty >= 1 && qty <= max;
    const value = (valid ? qty : 0) * (price || 0);
    const ch = computeCharges(side, value, chargesOn, symbol);
    const total = isBuy ? value + ch.total : value - ch.total;
    const pnl = !isBuy && valid ? total - avg * qty : null;
    return { us, isBuy, chargesOn, free, blocked, promised, max, valid, value, ch, total, pnl, market, closed: !!market && !market.open };
}

// Selling shows the capital-gains tax this sale would add (oldest shares first)
export function SaleTax({ symbol, qty, total }) {
    const { data } = useTax();
    if (!data || !(qty > 0)) return null;
    const est = estimateSaleTax(data.open, symbol, qty, total / qty, data.rules);
    if (!est) return null;
    const gain = est.short + est.long;
    const soon = est.longOn && est.short > 0 && (new Date(est.longOn) - Date.now()) / 86400000 <= 90;
    return (
        <>
            <Row label={est.long > 0 && est.short <= 0 ? "Est. tax (LTCG 12.5%)" : "Est. tax (STCG 20%)"}>{gain > 0 ? inr(est.tax) : <span className="text-muted">None, it's a loss</span>}</Row>
            {gain > 0 && est.long > 0 && <p className="text-[12px] text-muted -mt-1 mb-1">Long-term gains are tax-free up to ₹1.25 lakh a year, so you may owe less. {inr(data.year.exemptLeft, { decimals: 0 })} of that is left this year.</p>}
            {soon && <p className="text-[12px] text-up -mt-1 mb-1">These shares turn long-term on {new Date(est.longOn).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}. Selling after that drops the rate from 20% to 12.5%.</p>}
        </>
    );
}

export function ClosedNote({ market, us }) {
    return (
        <div className="flex gap-2.5 rounded-xl bg-goldsoft text-gold px-3 py-2.5 text-[13px] leading-snug">
            <FiClock className="mt-0.5 shrink-0" />
            <div><b className="font-semibold">{us ? "The US market is closed." : "Market is closed."}</b> Orders fill at the open, <b className="font-semibold">{whenText(market.nextOpen)}</b>, at that moment's price.</div>
        </div>
    );
}

export function ChargesRows({ side, ch, chargesOn, onSettings }) {
    const [open, setOpen] = useState(false);
    if (!chargesOn) return <Row label="Charges"><span className="text-muted">None · Beginner mode</span></Row>;
    return (
        <>
            <div className="flex items-center justify-between py-2 text-sm">
                <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex items-center gap-1 text-muted hover:text-ink">
                    Charges & taxes <FiChevronDown className={`transition-transform ${open ? "rotate-180" : ""}`} />
                </button>
                <span className="tnum text-ink">{side === "Buy" ? "+ " : "− "}{inr(ch.total)}</span>
            </div>
            {open && (
                <ul className="rounded-xl bg-sunken/70 px-3 py-2 mb-1 text-[13px]">
                    {ch.items.length === 0 && <li className="py-1 text-muted">Enter a quantity to see the breakdown.</li>}
                    {ch.items.map((it) => (
                        <li key={it.label} className="flex items-center justify-between py-1 gap-3">
                            <span className="flex items-center gap-1.5 text-muted" title={CHARGE_HELP[it.label]}>{it.label}<FiInfo className="opacity-60" aria-label={CHARGE_HELP[it.label]} /></span>
                            <span className="tnum">{inr(it.amount)}</span>
                        </li>
                    ))}
                    <li className="pt-1.5 mt-1 border-t border-line text-[12px] text-muted leading-snug">
                        Typical discount-broker rates. Turn on <Link to="/dashboard/setting" onClick={onSettings} className="text-accent hover:underline">Beginner mode</Link> to trade without charges.
                    </li>
                </ul>
            )}
        </>
    );
}

export default function OrderSheet({ side, symbol, price, holding = 0, avg = 0, onClose }) {
    const navigate = useNavigate();
    const [qtyText, setQtyText] = useState("1");
    const [busy, setBusy] = useState(false);
    const qty = Math.floor(Number(qtyText));
    const { us, isBuy, chargesOn, free, blocked, promised, max, valid, value, ch, total, pnl, market, closed } = useOrderCalc({ side, symbol, price, holding, avg, qty });
    const setQty = (n) => setQtyText(String(Math.max(1, Math.min(max || 1, n))));

    const submit = async (e) => {
        e.preventDefault();
        if (!valid || busy) return;
        setBusy(true);
        try {
            const r = await placeOrder(side, symbol, qty);
            onClose();
            if (isBuy && !r.queued) navigate("/dashboard/portfolio");
        } catch (err) {
            setBusy(false);
        }
    };

    return (
        <TradeSheet title={isBuy ? "Buy" : "Sell"} symbol={symbol} company={companyName(symbol)} onClose={onClose}>
            <form onSubmit={submit} className="flex flex-col">
                {closed && <div className="mb-2"><ClosedNote market={market} us={us} /></div>}
                <Row label={closed ? "Last price" : "Price"}>{inr(price)}</Row>
                {us && <p className="text-[12px] text-muted -mt-1 mb-1">US stock: priced in dollars, shown in rupees at today's USD/INR rate.</p>}
                {!isBuy && <Row label="Your average">{inr(avg)}</Row>}

                <div className="py-2">
                    <div className="flex items-center justify-between">
                        <label htmlFor="order-qty" className="text-sm text-muted">Quantity</label>
                        <span className="text-xs text-muted">
                            {isBuy ? `Up to ${max.toLocaleString("en-IN")} with your free cash` : `You can sell up to ${max}${promised ? ` (${promised} in a pending order)` : ""}`}
                        </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                        <button type="button" onClick={() => setQty((qty || 1) - 1)} aria-label="One less" className="w-10 h-10 rounded-lg border border-line text-lg hover:bg-sunken">−</button>
                        <input id="order-qty" type="number" inputMode="numeric" min={1} max={max} value={qtyText} onChange={(e) => setQtyText(e.target.value)}
                            className="tnum flex-1 min-w-0 h-10 rounded-lg border border-line bg-sunken/60 text-center font-semibold outline-none focus:border-accent/40 focus:bg-surface" />
                        <button type="button" onClick={() => setQty((qty || 0) + 1)} aria-label="One more" className="w-10 h-10 rounded-lg border border-line text-lg hover:bg-sunken">+</button>
                        {max > 1 && <button type="button" onClick={() => setQty(max)} className="h-10 px-3 rounded-lg border border-line text-xs font-medium text-muted hover:text-ink hover:bg-sunken">Max</button>}
                    </div>
                    {!valid && qtyText !== "" && <div className="text-xs text-down mt-1.5">{max < 1 ? (isBuy ? "Not enough free cash for even 1 share." : "Nothing left to sell.") : `Enter a whole number from 1 to ${max.toLocaleString("en-IN")}.`}</div>}
                </div>

                <div className="border-t border-line mt-2 pt-1">
                    <Row label="Order value">{inr(value)}</Row>
                    <ChargesRows side={side} ch={ch} chargesOn={chargesOn} onSettings={onClose} />
                    <Row label={isBuy ? "You pay" : "You get"} strong>{inr(total > 0 ? total : 0)}</Row>
                    {isBuy
                        ? <Row label="Free cash after">{inr(free - (valid ? total : 0))}</Row>
                        : pnl != null && <Row label="Profit / loss"><span className={tone(pnl)}>{pnl >= 0 ? "+" : "−"}{inr(Math.abs(pnl))}</span></Row>}
                    {!isBuy && valid && <SaleTax symbol={symbol} qty={qty} total={total} />}
                    {blocked > 0 && isBuy && <p className="text-[12px] text-muted -mt-1">{inr(blocked)} is set aside for your pending orders.</p>}
                </div>

                <div className="flex gap-2 mt-5">
                    <Button kind="ghost" className="flex-1" onClick={onClose}>Cancel</Button>
                    <Button kind={isBuy ? "buy" : "sell"} type="submit" className="flex-1" disabled={busy || !valid}>
                        {busy ? "Placing…" : closed ? `Place ${isBuy ? "buy" : "sell"} order` : `${isBuy ? "Buy" : "Sell"} now`}
                    </Button>
                </div>
                <p className="text-[11px] text-muted text-center mt-3">Virtual money. No real order is placed.</p>
            </form>
        </TradeSheet>
    );
}
