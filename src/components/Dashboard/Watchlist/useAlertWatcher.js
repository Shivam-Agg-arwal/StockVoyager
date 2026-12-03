// WL4: while the app is open, check active price alerts every minute and toast when one is crossed.
import { useEffect, useRef } from "react";
import { useSelector } from "react-redux";
import toast from "react-hot-toast";
import { useQuotes } from "../../../api/market";
import { markAlertTriggered } from "../../../api/me";
import { inr } from "../../../utils/format";

export default function useAlertWatcher() {
    const { user } = useSelector((s) => s.profile);
    const active = (user?.priceAlerts || []).filter((a) => !a.triggeredAt);
    const { quotes } = useQuotes(active.map((a) => a.symbol), { poll: 60_000 });
    const fired = useRef(new Set());

    useEffect(() => {
        active.forEach((a) => {
            const q = quotes[a.symbol];
            if (!q || fired.current.has(a._id)) return;
            const hit = a.direction === "above" ? q.lastPrice >= a.target : q.lastPrice <= a.target;
            if (hit) {
                fired.current.add(a._id);
                toast(`🔔 ${a.symbol} is ${a.direction} ${inr(a.target, { decimals: 0 })} · now ${inr(q.lastPrice)}`, { duration: 8000 });
                markAlertTriggered(a._id).catch(() => {});
            }
        });
    }, [quotes]); // eslint-disable-line react-hooks/exhaustive-deps
}
