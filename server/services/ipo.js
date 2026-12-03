// IPO simulator: sync NSE issues, run the allotment lottery after close, credit shares on listing day.
const User = require("../models/User");
const Stock = require("../models/Stock");
const Transaction = require("../models/Transaction");
const { IpoIssue, IpoApplication } = require("../models/Ipo");
const { PY_URL, ist, ymd, livePrice } = require("./market");

const MIN_APPLICATION = 15000;   // SEBI keeps the minimum lot value around ₹14–15k
const RETAIL_MAX = 200000;       // retail investors can apply for up to ₹2 lakh
const r2 = (n) => Math.round(n * 100) / 100;
const lotSizeFor = (high) => Math.max(1, Math.ceil(MIN_APPLICATION / high));

let feed = { at: 0, data: { current: [], upcoming: [], recent: [] } };
async function fetchFeed() {
    if (Date.now() - feed.at < 10 * 60e3 && feed.at) return feed.data;
    const d = await (await fetch(`${PY_URL}/market/ipos`)).json();
    feed = { at: Date.now(), data: { current: d.current || [], upcoming: d.upcoming || [], recent: d.recent || [] } };
    // remember details (and the latest subscription) so allotment works after NSE drops the issue
    for (const row of [...feed.data.current, ...feed.data.upcoming, ...feed.data.recent]) {
        if (!row.symbol) continue;
        const set = { company: row.company, start: row.start, end: row.end, updatedAt: new Date() };
        if (row.low) set.low = row.low;
        if (row.high) set.high = row.high;
        if (row.subscription != null) set.subscription = row.subscription;
        if (row.listingDate) set.listingDate = row.listingDate;
        if (row.issuePrice) set.issuePrice = row.issuePrice;
        await IpoIssue.updateOne({ symbol: row.symbol }, { $set: set }, { upsert: true });
    }
    return feed.data;
}

const decorate = (row) => {
    if (!row.high) return row;
    const lotSize = lotSizeFor(row.high);
    return { ...row, lotSize, lotValue: r2(lotSize * row.high), maxLots: Math.max(1, Math.floor(RETAIL_MAX / (lotSize * row.high))) };
};

async function listIpos() {
    const d = await fetchFeed();
    return { current: d.current.map(decorate), upcoming: d.upcoming.map(decorate), recent: d.recent.map(decorate) };
}

async function addTxn(userId, fields, walletDelta = 0) {
    const txn = await Transaction.create({ user: userId, ...fields });
    await User.updateOne({ _id: userId }, { $push: { transactions: txn._id }, ...(walletDelta ? { $inc: { walletBalance: walletDelta } } : {}) });
    return txn;
}

// After the issue closes: retail lottery. Oversubscribed → each applicant gets 1 lot with chance 1/x.
async function allot(app, issue, rand = Math.random) {
    const x = issue && issue.subscription > 0 ? issue.subscription : 1;
    const chance = x <= 1 ? 1 : 1 / x;
    let lots = 0;
    if (x <= 1) lots = app.lots;
    else if (rand() < chance) lots = 1;
    const shares = lots * app.lotSize;
    const refund = r2(app.amount - shares * app.price);
    const won = await IpoApplication.findOneAndUpdate(
        { _id: app._id, status: "applied" },
        { status: shares ? "allotted" : "not_allotted", allottedShares: shares, subscriptionAtClose: x, chance, decidedAt: new Date() },
        { new: true });
    if (!won) return null;
    if (refund > 0) {
        await addTxn(app.user, { stockSymbol: app.symbol, quantity: 0, price: 0, tradeValue: refund, orderType: "Refund", note: shares ? `IPO refund for lots not allotted` : `IPO not allotted, full refund` }, refund);
        await User.updateOne({ _id: app.user }, { $inc: { ipoBlocked: -refund } });
    }
    return won;
}

// Listing day: shares arrive in the portfolio at the issue price.
async function list(app, issue) {
    const price = issue.issuePrice || app.price;
    const done = await IpoApplication.findOneAndUpdate({ _id: app._id, status: "allotted" }, { status: "listed", listedAt: new Date() }, { new: true });
    if (!done) return null;
    const user = await User.findById(app.user).populate("portfolio");
    if (!user) return null;
    const cost = r2(app.allottedShares * price);
    const existing = user.portfolio.find((s) => s.stockSymbol === app.symbol);
    if (existing) {
        await Stock.updateOne({ _id: existing._id }, { $inc: { quantity: app.allottedShares, buy_cost: cost } });
    } else {
        const st = await Stock.create({ stockSymbol: app.symbol, quantity: app.allottedShares, buy_cost: cost, current_price: price });
        user.portfolio.push(st._id);
    }
    user.boughtAmt += cost;
    user.portfolioBalance += cost;
    user.ipoBlocked = r2(Math.max(0, (user.ipoBlocked || 0) - app.allottedShares * app.price));
    await user.save();
    // a lower final price than the band top means part of the blocked money comes back
    const diff = r2(app.allottedShares * app.price - cost);
    await addTxn(app.user, { stockSymbol: app.symbol, quantity: app.allottedShares, price, tradeValue: cost, orderType: "IPO", note: `IPO shares credited at ₹${price}` }, diff > 0 ? diff : 0);
    return done;
}

async function processIpos({ today = ymd(ist()), rand } = {}) {
    try { await fetchFeed(); } catch (e) { /* use stored issue data */ }
    const pending = await IpoApplication.find({ status: { $in: ["applied", "allotted"] } });
    let allotted = 0, listed = 0;
    for (const app of pending) {
        const issue = await IpoIssue.findOne({ symbol: app.symbol });
        if (app.status === "applied" && issue && issue.end && issue.end < today) {
            if (await allot(app, issue, rand)) allotted++;
        }
    }
    for (const app of await IpoApplication.find({ status: "allotted" })) {
        const issue = await IpoIssue.findOne({ symbol: app.symbol });
        if (issue && issue.listingDate && issue.listingDate <= today && (await livePrice(app.symbol))) {
            if (await list(app, issue)) listed++;
        }
    }
    return { allotted, listed };
}

module.exports = { listIpos, processIpos, fetchFeed, lotSizeFor, RETAIL_MAX, addTxn, allot, list };
