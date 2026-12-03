// G4: Market open / closed chip with countdown (NSE hours, holidays skipped).
import React, { useEffect, useState } from "react";
import { marketClock, useMarket } from "../../api/market";
import { cx } from "../ui";
import { usePrefs } from "../../utils/prefs";

const fmt = (m) => (m >= 60 * 24 ? `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);

export default function MarketChip() {
    const { data } = useMarket({ poll: 0 });
    const [, tick] = useState(0);
    useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 30_000); return () => clearInterval(id); }, []);
    const prefs = usePrefs();
    const c = marketClock(data?.holidays || []);
    if (!prefs.showMarketChip) return null;
    const title = c.open
        ? `NSE is open. Closes 3:30 PM IST (${fmt(c.minutesLeft)} left).`
        : c.holidayToday ? `NSE closed today for ${c.holidayToday.name}.` : `NSE opens ${c.nextOpen.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })} at 9:15 AM IST.`;
    return (
        <span title={title} className={cx("hidden lg:inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium whitespace-nowrap border",
            c.open ? "bg-upsoft text-up border-up/20" : "bg-sunken text-muted border-line")}>
            <span className={cx("w-1.5 h-1.5 rounded-full", c.open ? "bg-up animate-pulseDot" : "bg-faint")} />
            {c.open ? <>Market open · <span className="tnum">{fmt(c.minutesLeft)}</span> left</> : <>Closed · opens in <span className="tnum">{fmt(c.minutesUntil)}</span></>}
        </span>
    );
}
