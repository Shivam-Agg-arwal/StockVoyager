const User = require("../models/User");
const Transaction = require("../models/Transaction");
const { taxReport } = require("../services/tax");
const Order = require("../models/Order");
const { marketClock, livePrice, whenText } = require("../services/market");
const { computeCharges } = require("../services/charges");
const { executeBuy, executeSell, TradeError, blockedCash, pendingSellQty, rs, r2 } = require("../services/trade");

const MAX_QTY = 1000000;

const populated = (id) =>
    User.findById(id)
        .select("-password")
        .populate("additionalDetails")
        .populate("portfolio")
        .populate("transactions")
        .populate("portfolioGraph");

const bad = (res, status, toastMessage) => res.status(status).json({ success: false, message: toastMessage, toastMessage });

function parseOrder(body) {
    const symbol = String(body.symbol || "").trim().toUpperCase();
    const quantity = Number(body.quantity);
    if (!symbol || !/^[A-Z0-9&\-]{1,20}(\.US)?$/.test(symbol)) return { error: "Pick a valid NSE stock" };
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) return { error: "Quantity must be a whole number of at least 1" };
    return { symbol, quantity };
}

// Market closed: check the order now, then queue it for the next open.
async function queue(req, res, side, symbol, quantity, clock) {
    const user = await User.findById(req.user.id).populate("portfolio");
    if (!user) return bad(res, 404, "Account not found. Log in again.");
    const price = await livePrice(symbol);
    if (!price) return bad(res, 503, "Price isn't available right now. Try again in a moment.");
    let estTotal = 0;
    if (side === "Buy") {
        const value = r2(price * quantity);
        estTotal = r2(value + computeCharges("Buy", value, user.chargesOn !== false, symbol).total);
        const free = r2(user.walletBalance - (await blockedCash(user._id)));
        if (estTotal > free + 1e-6) return bad(res, 400, `Not enough virtual cash: this order needs about ${rs(estTotal)} and you have ${rs(Math.max(0, free))} free.`);
    } else {
        const holding = user.portfolio.find((s) => s.stockSymbol === symbol);
        const promised = await pendingSellQty(user._id, symbol);
        if (!holding) return bad(res, 400, `You don't hold any ${symbol}.`);
        if (quantity > holding.quantity - promised) return bad(res, 400, promised
            ? `You hold ${holding.quantity} ${symbol}, and ${promised} are already in a pending sell order.`
            : `You only hold ${holding.quantity} ${symbol}.`);
    }
    const order = await Order.create({ user: user._id, stockSymbol: symbol, side, quantity, estPrice: price, estTotal });
    return res.status(200).json({
        success: true,
        queued: true,
        order,
        message: "Order queued",
        toastMessage: `${/\.US$/.test(symbol) ? "The US market" : "The market"} is closed. Your order to ${side.toLowerCase()} ${quantity} ${symbol} will fill at the open (${whenText(clock.nextOpen)}).`,
        data: await populated(user._id),
    });
}

async function trade(req, res, side) {
    try {
        const order = parseOrder(req.body);
        if (order.error) return bad(res, 400, order.error);
        const { symbol, quantity } = order;
        const clock = await marketClock(new Date(), symbol);
        if (!clock.open) return await queue(req, res, side, symbol, quantity, clock);

        const price = await livePrice(symbol);
        if (!price) return bad(res, 503, "Live price isn't available right now. Try again in a moment.");
        const r = side === "Buy" ? await executeBuy(req.user.id, symbol, quantity, price) : await executeSell(req.user.id, symbol, quantity, price);
        const chargeText = r.charges ? ` · charges ${rs(r.charges)}` : "";
        const pnlText = side === "Sell"
            ? (Math.abs(r.pnl) < 0.005 ? " (no profit or loss)" : ` (${r.pnl > 0 ? "profit" : "loss"} ${rs(Math.abs(r.pnl))})`)
            : "";
        return res.status(200).json({
            success: true,
            message: side === "Buy" ? "Stock purchase successful" : "Stock sell successful",
            toastMessage: `${side === "Buy" ? "Bought" : "Sold"} ${quantity} ${symbol} at ${rs(price)}${pnlText}${chargeText}`,
            price,
            charges: r.charges,
            data: await populated(req.user.id),
        });
    } catch (error) {
        if (error instanceof TradeError) return bad(res, error.status, error.message);
        console.error(`Stock ${side} failed`, error);
        return bad(res, 500, "Couldn't place the order. Try again.");
    }
}

exports.buyStock = (req, res) => trade(req, res, "Buy");
exports.sellStock = (req, res) => trade(req, res, "Sell");

// Pending + recent orders, blocked cash and the market clock for the trade sheet.
exports.listOrders = async (req, res) => {
    try {
        const [orders, blocked, clock, us] = await Promise.all([
            Order.find({ user: req.user.id }).sort({ createdAt: -1 }).limit(30),
            blockedCash(req.user.id),
            marketClock(),
            marketClock(new Date(), "X.US"),
        ]);
        const pick = (c) => ({ open: c.open, nextOpen: c.nextOpen, closesAt: c.closesAt });
        return res.json({ success: true, orders, blocked, market: pick(clock), usMarket: pick(us) });
    } catch (e) {
        return bad(res, 500, "Couldn't load your orders.");
    }
};

exports.cancelOrder = async (req, res) => {
    try {
        const o = await Order.findOneAndUpdate({ _id: req.params.id, user: req.user.id, status: "pending" }, { status: "cancelled", doneAt: new Date() }, { new: true });
        if (!o) return bad(res, 404, "This order can't be cancelled. It may already be filled.");
        return res.json({ success: true, order: o, toastMessage: `Cancelled: ${o.side.toLowerCase()} ${o.quantity} ${o.stockSymbol}` });
    } catch (e) {
        return bad(res, 400, "This order can't be cancelled.");
    }
};

exports.setCharges = async (req, res) => {
    const on = !!req.body.on;
    await User.updateOne({ _id: req.user.id }, { chargesOn: on });
    return res.json({ success: true, chargesOn: on });
};

// Capital gains this financial year (STCG / LTCG), plus open lots for "becomes long-term on" hints.
exports.tax = async (req, res) => {
    try {
        const txns = await Transaction.find({ user: req.user.id }).select("stockSymbol quantity price tradeValue orderType orderDate charges chargeItems").lean();
        return res.json({ success: true, ...taxReport(txns) });
    } catch (e) {
        console.error("tax report failed", e);
        return bad(res, 500, "Couldn't work out your tax report.");
    }
};
