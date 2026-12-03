// The one place that moves money and shares for a trade. Used by instant trades and by queued orders.
const Stock = require("../models/Stock");
const Transaction = require("../models/Transaction");
const User = require("../models/User");
const Order = require("../models/Order");
const { computeCharges } = require("./charges");

class TradeError extends Error {
    constructor(message, status = 400) { super(message); this.status = status; }
}
const r2 = (n) => Math.round(n * 100) / 100;
const rs = (n) => `₹${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// cash reserved by this user's pending buy orders
async function blockedCash(userId, exceptOrderId) {
    const q = { user: userId, side: "Buy", status: "pending" };
    if (exceptOrderId) q._id = { $ne: exceptOrderId };
    const rows = await Order.find(q).select("estTotal");
    return r2(rows.reduce((s, o) => s + (o.estTotal || 0), 0));
}
// shares already promised to pending sell orders
async function pendingSellQty(userId, symbol, exceptOrderId) {
    const q = { user: userId, side: "Sell", status: "pending", stockSymbol: symbol };
    if (exceptOrderId) q._id = { $ne: exceptOrderId };
    const rows = await Order.find(q).select("quantity");
    return rows.reduce((s, o) => s + o.quantity, 0);
}

async function executeBuy(userId, symbol, quantity, price, { orderId } = {}) {
    const user = await User.findById(userId).populate("portfolio");
    if (!user) throw new TradeError("Account not found. Log in again.", 404);
    const value = r2(price * quantity);
    const ch = computeCharges("Buy", value, user.chargesOn !== false, symbol);
    const cost = r2(value + ch.total);
    const available = r2(user.walletBalance - (await blockedCash(user._id, orderId)));
    if (cost > available + 1e-6) {
        throw new TradeError(`Not enough virtual cash: this order costs ${rs(cost)}${ch.total ? " with charges" : ""} and you have ${rs(Math.max(0, available))} free.`);
    }
    const existing = user.portfolio.find((s) => s.stockSymbol === symbol);
    if (existing) {
        await Stock.findByIdAndUpdate(existing._id, { quantity: existing.quantity + quantity, buy_cost: existing.buy_cost + cost, current_price: price });
    } else {
        const created = await Stock.create({ stockSymbol: symbol, quantity, buy_cost: cost, current_price: price });
        user.portfolio.push(created._id);
    }
    const txn = await Transaction.create({ user: user._id, stockSymbol: symbol, quantity, price, tradeValue: value, orderType: "Buy", charges: ch.total, chargeItems: ch.items });
    user.transactions.push(txn._id);
    user.walletBalance = r2(user.walletBalance - cost);
    user.boughtAmt += cost;
    user.portfolioBalance += cost;
    await user.save();
    return { user, txn, value, charges: ch.total, total: cost };
}

async function executeSell(userId, symbol, quantity, price, { orderId } = {}) {
    const user = await User.findById(userId).populate("portfolio");
    if (!user) throw new TradeError("Account not found. Log in again.", 404);
    const holding = user.portfolio.find((s) => s.stockSymbol === symbol);
    if (!holding || holding.quantity < 1) throw new TradeError(`You don't hold any ${symbol}.`);
    const promised = await pendingSellQty(user._id, symbol, orderId);
    if (quantity > holding.quantity - promised) {
        throw new TradeError(promised
            ? `You hold ${holding.quantity} ${symbol}, and ${promised} are already in a pending sell order.`
            : `You only hold ${holding.quantity} ${symbol}.`);
    }
    const value = r2(price * quantity);
    const ch = computeCharges("Sell", value, user.chargesOn !== false, symbol);
    const proceeds = r2(value - ch.total);
    const costSold = (holding.buy_cost * quantity) / holding.quantity;
    if (quantity === holding.quantity) {
        user.portfolio = user.portfolio.filter((s) => String(s._id) !== String(holding._id));
        await Stock.findByIdAndDelete(holding._id);
    } else {
        await Stock.findByIdAndUpdate(holding._id, { quantity: holding.quantity - quantity, buy_cost: holding.buy_cost - costSold, current_price: price });
    }
    const txn = await Transaction.create({ user: user._id, stockSymbol: symbol, quantity, price, tradeValue: value, orderType: "Sell", charges: ch.total, chargeItems: ch.items });
    user.transactions.push(txn._id);
    user.walletBalance = r2(user.walletBalance + proceeds);
    user.boughtAmt = Math.max(0, user.boughtAmt - costSold);
    user.portfolioBalance = Math.max(0, user.portfolioBalance - costSold);
    await user.save();
    return { user, txn, value, charges: ch.total, total: proceeds, pnl: r2(proceeds - costSold) };
}

module.exports = { executeBuy, executeSell, TradeError, blockedCash, pendingSellQty, rs, r2 };
