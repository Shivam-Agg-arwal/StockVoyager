const User = require("../models/User");
const { IpoIssue, IpoApplication } = require("../models/Ipo");
const { listIpos, fetchFeed, lotSizeFor, RETAIL_MAX, addTxn } = require("../services/ipo");
const { blockedCash, rs, r2 } = require("../services/trade");
const { ist, ymd } = require("../services/market");

const bad = (res, status, toastMessage) => res.status(status).json({ success: false, message: toastMessage, toastMessage });

exports.getIpos = async (req, res) => {
    try {
        const [lists, mine] = await Promise.all([
            listIpos().catch(() => ({ current: [], upcoming: [], recent: [] })),
            IpoApplication.find({ user: req.user.id }).sort({ appliedAt: -1 }).limit(30),
        ]);
        return res.json({ success: true, ...lists, mine, today: ymd(ist()) });
    } catch (e) {
        return bad(res, 500, "Couldn't load IPOs.");
    }
};

exports.apply = async (req, res) => {
    try {
        const symbol = String(req.body.symbol || "").toUpperCase();
        const lots = Number(req.body.lots);
        const feed = await fetchFeed().catch(() => null);
        const row = feed && feed.current.find((r) => r.symbol === symbol);
        const today = ymd(ist());
        if (!row || !row.high || !(row.start <= today && today <= row.end)) return bad(res, 400, "This IPO isn't open for applications right now.");
        const lotSize = lotSizeFor(row.high);
        const maxLots = Math.max(1, Math.floor(RETAIL_MAX / (lotSize * row.high)));
        if (!Number.isInteger(lots) || lots < 1 || lots > maxLots) return bad(res, 400, `Choose between 1 and ${maxLots} lots.`);
        const amount = r2(lots * lotSize * row.high);
        const user = await User.findById(req.user.id);
        const free = r2(user.walletBalance - (await blockedCash(user._id)));
        if (amount > free + 1e-6) return bad(res, 400, `Not enough virtual cash: ${lots} lot${lots > 1 ? "s" : ""} need ${rs(amount)} and you have ${rs(Math.max(0, free))} free.`);
        let app;
        try {
            app = await IpoApplication.create({ user: user._id, symbol, company: row.company, price: row.high, lotSize, lots, amount });
        } catch (e) {
            if (e.code === 11000) return bad(res, 400, "You've already applied for this IPO.");
            throw e;
        }
        await addTxn(user._id, { stockSymbol: symbol, quantity: 0, price: row.high, tradeValue: amount, orderType: "IPO", note: `Applied for ${lots} lot${lots > 1 ? "s" : ""} (${lots * lotSize} shares), money blocked` }, -amount);
        await User.updateOne({ _id: user._id }, { $inc: { ipoBlocked: amount } });
        return res.json({ success: true, application: app, toastMessage: `Applied for ${row.company}. ${rs(amount)} is blocked until allotment.` });
    } catch (e) {
        console.error("IPO apply failed", e);
        return bad(res, 500, "Couldn't apply. Try again.");
    }
};

exports.withdraw = async (req, res) => {
    try {
        const app = await IpoApplication.findOne({ _id: req.params.id, user: req.user.id, status: "applied" });
        if (!app) return bad(res, 404, "This application can't be withdrawn.");
        const issue = await IpoIssue.findOne({ symbol: app.symbol });
        if (issue && issue.end && issue.end < ymd(ist())) return bad(res, 400, "The issue has closed, so you can't withdraw now.");
        // removed (not kept as "withdrawn") so the user can apply again while the issue is open
        const done = await IpoApplication.findOneAndDelete({ _id: app._id, status: "applied" });
        if (!done) return bad(res, 400, "This application can't be withdrawn.");
        await addTxn(app.user, { stockSymbol: app.symbol, quantity: 0, price: 0, tradeValue: app.amount, orderType: "Refund", note: "IPO application withdrawn" }, app.amount);
        await User.updateOne({ _id: app.user }, { $inc: { ipoBlocked: -app.amount } });
        return res.json({ success: true, toastMessage: `Withdrawn. ${rs(app.amount)} is back in your wallet.` });
    } catch (e) {
        return bad(res, 500, "Couldn't withdraw. Try again.");
    }
};
