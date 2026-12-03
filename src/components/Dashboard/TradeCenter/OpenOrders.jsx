// Orders waiting for the market to open, with cancel. Hidden when there are none.
import React from "react";
import { Link } from "react-router-dom";
import { FiClock } from "react-icons/fi";
import { useOrders, cancelOrder } from "../../../api/trade";
import { Card, CardHead, Pill, Button, Logo } from "../../ui";
import { inr } from "../../../utils/format";
import { companyName } from "../../../utils/stocks";

const when = (d) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", hour: "numeric", minute: "2-digit" });

export default function OpenOrders({ showRecent = false }) {
    const { orders, market } = useOrders();
    const pending = orders.filter((o) => o.status === "pending");
    // recently failed orders explain themselves once (within 2 days)
    const recent = showRecent ? orders.filter((o) => o.status === "failed" && Date.now() - new Date(o.doneAt) < 2 * 86400000) : [];
    if (!pending.length && !recent.length) return null;
    return (
        <Card className="p-4 md:p-5">
            <CardHead title={`Open orders · ${pending.length}`} right={market && !market.open && <span className="text-xs text-muted flex items-center gap-1"><FiClock /> Fill at {when(market.nextOpen)}</span>} />
            <ul className="divide-y divide-line">
                {pending.map((o) => (
                    <li key={o._id} className="py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <Pill kind={o.side === "Buy" ? "up" : "down"}>{o.side}</Pill>
                        <Link to={`/dashboard/stockView/${o.stockSymbol}`} className="flex items-center gap-2 min-w-0 flex-1 hover:text-accent">
                            <Logo text={companyName(o.stockSymbol)} size={26} />
                            <span className="font-semibold text-sm">{o.stockSymbol}</span>
                            <span className="text-sm text-muted tnum">× {o.quantity}</span>
                        </Link>
                        <span className="text-xs text-muted tnum">{o.side === "Buy" ? `≈ ${inr(o.estTotal)} set aside` : `last ${inr(o.estPrice)}`}</span>
                        <Button kind="ghost" size="sm" onClick={() => cancelOrder(o._id).catch(() => {})}>Cancel</Button>
                    </li>
                ))}
                {recent.map((o) => (
                    <li key={o._id} className="py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Pill kind="grey">Not filled</Pill>
                        <span className="text-sm font-semibold">{o.side} {o.stockSymbol} × {o.quantity}</span>
                        <span className="text-xs text-down w-full sm:w-auto">{o.reason}</span>
                    </li>
                ))}
            </ul>
        </Card>
    );
}
