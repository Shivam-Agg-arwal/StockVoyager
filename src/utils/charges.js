// Typical charges for an NSE delivery trade at a discount broker (approximate, for learning).
// Keep in sync with server/services/charges.js.
const RATES = { brokerageCap: 20, brokeragePct: 0.001, stt: 0.001, exchange: 0.0000297, sebi: 0.000001, gst: 0.18, stamp: 0.00015, dp: 15.93, usFx: 0.005 };
const r2 = (n) => Math.round(n * 100) / 100;

export const CHARGE_HELP = {
    Brokerage: "The broker's fee: ₹20 or 0.1% per order, whichever is lower.",
    STT: "Securities Transaction Tax, 0.1% on both buying and selling.",
    "Exchange charge": "NSE's fee for running the trade.",
    "SEBI fee": "The market regulator's fee, ₹10 per crore.",
    GST: "18% tax on brokerage and exchange fees.",
    "Stamp duty": "Government duty on buying, 0.015%.",
    "DP charge": "Depository fee for moving shares out of your demat account when you sell.",
    "Currency conversion": "Rupees are converted to dollars (and back when you sell). Platforms usually charge about 0.5% for this.",
};

export function computeCharges(side, value, on = true, symbol = "") {
    if (!on || !(value > 0)) return { total: 0, items: [] };
    if (/\.US$/.test(symbol)) {
        // US stocks from India: no STT or stamp duty; you pay currency conversion (typically ~0.5%) plus GST on it
        const fx = r2(value * RATES.usFx);
        const items = [["Currency conversion", fx], ["GST", r2(fx * RATES.gst)]];
        return { total: r2(fx + r2(fx * RATES.gst)), items: items.map(([label, amount]) => ({ label, amount })) };
    }
    const brokerage = r2(Math.min(RATES.brokerageCap, value * RATES.brokeragePct));
    const stt = r2(value * RATES.stt);
    const exchange = r2(value * RATES.exchange);
    const sebi = r2(value * RATES.sebi);
    const gst = r2((brokerage + exchange + sebi) * RATES.gst);
    const items = [["Brokerage", brokerage], ["STT", stt], ["Exchange charge", exchange], ["SEBI fee", sebi], ["GST", gst]];
    if (side === "Buy") items.push(["Stamp duty", r2(value * RATES.stamp)]);
    else items.push(["DP charge", RATES.dp]);
    const total = r2(items.reduce((s, [, v]) => s + v, 0));
    return { total, items: items.map(([label, amount]) => ({ label, amount })) };
}
