// Fills orders that were placed while the market was closed, once it opens.
const Order = require("../models/Order");
const { marketClock, livePrices } = require("./market");
const { executeBuy, executeSell } = require("./trade");

let running = false;
async function fillPending() {
    if (running) return { skipped: true };
    running = true;
    let filled = 0, failed = 0;
    try {
        const now = new Date();
        const [nse, us] = [await marketClock(now), await marketClock(now, "X.US")];
        if (!nse.open && !us.open) return { open: false };
        const all = await Order.find({ status: "pending" }).sort({ createdAt: 1 }).limit(500);
        // only orders whose exchange is open right now
        const pending = all.filter((o) => (/\.US$/.test(o.stockSymbol) ? us.open : nse.open));
        if (!pending.length) return { open: true, filled: 0 };
        const prices = await livePrices([...new Set(pending.map((o) => o.stockSymbol))]).catch(() => ({}));
        // sells first, so cash from a sell can pay for a buy placed in the same night
        pending.sort((a, b) => (a.side === b.side ? a.createdAt - b.createdAt : a.side === "Sell" ? -1 : 1));
        for (const o of pending) {
            const price = prices[o.stockSymbol];
            if (!price) continue; // no price yet: try again next minute
            // claim the order so two fillers can never run it twice
            const claimed = await Order.findOneAndUpdate({ _id: o._id, status: "pending" }, { status: "filling" }, { new: true });
            if (!claimed) continue;
            try {
                const fn = o.side === "Buy" ? executeBuy : executeSell;
                const r = await fn(o.user, o.stockSymbol, o.quantity, price, { orderId: o._id });
                await Order.updateOne({ _id: o._id }, { status: "filled", fillPrice: price, transaction: r.txn._id, doneAt: new Date() });
                filled++;
            } catch (e) {
                await Order.updateOne({ _id: o._id }, { status: "failed", reason: e.status ? e.message : "Couldn't fill this order.", doneAt: new Date() });
                failed++;
            }
        }
        return { open: true, filled, failed };
    } finally {
        running = false;
    }
}

module.exports = { fillPending };
