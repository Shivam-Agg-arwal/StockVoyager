import { useEffect, useState, useCallback } from "react";
// Orders, charges setting and IPO calls.
import axios from "axios";
import toast from "react-hot-toast";
import store from "../components/store/store";
import { saveUser } from "./me";

const BASE = (import.meta.env.VITE_API_URL || "http://localhost:4000") + "/api/v1";
const auth = () => ({ headers: { Authorization: `Bearer ${store.getState().auth.token}` } });
const errText = (err, fallback) => err?.response?.data?.toastMessage || fallback;

export async function placeOrder(side, symbol, quantity) {
    try {
        const res = await axios.post(`${BASE}/stock/${side === "Buy" ? "buyStock" : "sellStock"}`, { symbol, quantity }, auth());
        saveUser(res.data.data);
        const sym = String(symbol).replace(/\.US$/, "");
        if (res.data.queued) {
            toast.success(`Order placed: ${side.toLowerCase()} ${quantity} ${sym}`, {
                description: res.data.toastMessage.replace(/^.*will fill at the open/, "Fills at the open").replace(/\.$/, ""),
                action: { label: "Orders", to: "/dashboard/tradeCenter" },
                duration: 6000,
            });
        } else {
            // "Bought 3 ITC at ₹299.00 (profit ₹12.00) · charges ₹2.13" -> title + detail line
            const [, rest = ""] = res.data.toastMessage.split(/ at (.*)/s);
            toast.success(`${side === "Buy" ? "Bought" : "Sold"} ${quantity} ${sym}`, {
                description: rest ? `At ${rest}` : undefined,
                action: { label: "Portfolio", to: "/dashboard/portfolio" },
            });
        }
        window.dispatchEvent(new Event("sv:orders"));
        return res.data;
    } catch (err) {
        toast.error(errText(err, "Couldn't place the order. Try again."));
        throw err;
    }
}

export const getOrders = () => axios.get(`${BASE}/stock/orders`, auth()).then((r) => r.data);

export async function cancelOrder(id) {
    try {
        const r = await axios.post(`${BASE}/stock/orders/${id}/cancel`, {}, auth());
        toast.success("Order cancelled", { description: r.data.toastMessage.replace(/^Cancelled: /, "") });
        window.dispatchEvent(new Event("sv:orders"));
        return r.data;
    } catch (err) {
        toast.error(errText(err, "Couldn't cancel the order."));
        throw err;
    }
}

export async function setChargesOn(on) {
    await axios.post(`${BASE}/stock/charges`, { on }, auth());
    const u = store.getState().profile.user;
    if (u) saveUser({ ...u, chargesOn: on });
}

export const getIpos = () => axios.get(`${BASE}/ipo`, auth()).then((r) => r.data);

export async function applyIpo(symbol, lots) {
    try {
        const r = await axios.post(`${BASE}/ipo/apply`, { symbol, lots }, auth());
        toast.success("IPO application sent", { description: r.data.toastMessage.replace(/^Applied for /, "").trim(), duration: 5000 });
        return r.data;
    } catch (err) {
        toast.error(errText(err, "Couldn't apply. Try again."));
        throw err;
    }
}

export async function withdrawIpo(id) {
    try {
        const r = await axios.post(`${BASE}/ipo/${id}/withdraw`, {}, auth());
        toast.success(r.data.toastMessage);
        return r.data;
    } catch (err) {
        toast.error(errText(err, "Couldn't withdraw."));
        throw err;
    }
}

// Pending orders + blocked cash + market clock; refreshes when an order changes anywhere in the app.
export function useOrders({ poll = 60_000 } = {}) {
    const [state, setState] = useState({ orders: [], blocked: 0, market: null, loading: true });
    const load = useCallback(() => getOrders().then((d) => setState({ ...d, loading: false })).catch(() => setState((s) => ({ ...s, loading: false }))), []);
    useEffect(() => {
        load();
        const t = setInterval(load, poll);
        window.addEventListener("sv:orders", load);
        return () => { clearInterval(t); window.removeEventListener("sv:orders", load); };
    }, [load, poll]);
    return { ...state, reload: load };
}

// Capital gains report (this financial year) + open lots; refreshes after trades.
export const getTax = () => axios.get(`${BASE}/stock/tax`, auth()).then((r) => r.data);
export function useTax() {
    const [state, setState] = useState({ data: null, loading: true });
    const load = useCallback(() => getTax().then((d) => setState({ data: d, loading: false })).catch(() => setState({ data: null, loading: false })), []);
    useEffect(() => {
        load();
        window.addEventListener("sv:orders", load);
        return () => window.removeEventListener("sv:orders", load);
    }, [load]);
    return state;
}

// Estimated tax on selling `qty` now, matching the oldest lots first (before the yearly ₹1.25 lakh exemption)
export function estimateSaleTax(open, symbol, qty, netPerShare, rules) {
    const entry = (open || []).find((o) => o.symbol === symbol);
    if (!entry || entry.category !== "equity" || !(qty > 0)) return null;
    let left = qty, short = 0, long = 0;
    const now = Date.now();
    for (const lot of entry.lots) {
        if (left <= 0) break;
        const take = Math.min(lot.qty, left);
        const g = take * (netPerShare - lot.costPerShare);
        if (now >= new Date(lot.longOn).getTime()) long += g; else short += g;
        left -= take;
    }
    const tax = Math.max(0, short) * rules.stcgRate + Math.max(0, long) * rules.ltcgRate;
    const firstShort = entry.lots.find((l) => now < new Date(l.longOn).getTime());
    return { short, long, tax: tax * (1 + rules.cess), longOn: firstShort ? firstShort.longOn : null };
}
