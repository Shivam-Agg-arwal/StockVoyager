// Credits dividends and applies bonus issues and splits to holdings, the way a real demat account does.
const User = require("../models/User");
const Stock = require("../models/Stock");
const Transaction = require("../models/Transaction");
const CorporateCredit = require("../models/CorporateCredit");
const { PY_URL, ist, ymd } = require("./market");

// Only actions on or after this date are applied, so old accounts don't get years of back-pay.
const START = process.env.CORP_ACTIONS_FROM || "2026-12-03";
const LOOKBACK_DAYS = 10;
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

function exDate(s) {
    const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(String(s || "").trim());
    if (!m) return null;
    return `${m[3]}-${String(MONTHS[m[2].toLowerCase()] + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

// "Dividend - Rs 8 Per Share /Special Dividend - Rs 2.75 Per Share" -> 10.75
// "Bonus 1:1" -> {kind:Bonus, factor:2}; "Face Value Split ... From Rs 10/- To Rs 2/-" -> {kind:Split, factor:5}
function parsePurpose(p) {
    const text = String(p || "");
    const divs = [...text.matchAll(/dividend\s*-\s*(?:rs|re)\.?\s*([\d.]+)/gi)].map((m) => Number(m[1])).filter((n) => n > 0);
    if (divs.length) return { kind: "Dividend", perShare: Math.round(divs.reduce((a, b) => a + b, 0) * 100) / 100 };
    const bonus = /bonus\s*(\d+)\s*:\s*(\d+)/i.exec(text);
    if (bonus) return { kind: "Bonus", factor: 1 + Number(bonus[1]) / Number(bonus[2]) };
    const split = /split.*?from\s*(?:rs|re)\.?\s*([\d.]+).*?to\s*(?:rs|re)\.?\s*([\d.]+)/i.exec(text);
    if (split && Number(split[2]) > 0) return { kind: "Split", factor: Number(split[1]) / Number(split[2]) };
    return null;
}

// shares held at the start of the ex-date = now − bought since + sold since
async function sharesOnExDate(userId, symbol, nowQty, exYmd) {
    const since = new Date(new Date(`${exYmd}T00:00:00+05:30`));
    const txns = await Transaction.find({ user: userId, stockSymbol: symbol, orderDate: { $gte: since }, orderType: { $in: ["Buy", "Sell", "IPO"] } }).select("orderType quantity");
    let q = nowQty;
    for (const t of txns) q += t.orderType === "Sell" ? t.quantity : -t.quantity;
    return Math.max(0, Math.floor(q));
}

async function applyOne(user, holding, ex, purpose, parsed) {
    const shares = await sharesOnExDate(user._id, holding.stockSymbol, holding.quantity, ex);
    if (shares < 1) return null;
    let credit;
    try {
        credit = await CorporateCredit.create({ user: user._id, symbol: holding.stockSymbol, exDate: ex, purpose, kind: parsed.kind, shares });
    } catch (e) {
        if (e.code === 11000) return null; // already applied
        throw e;
    }
    if (parsed.kind === "Dividend") {
        const amount = Math.round(shares * parsed.perShare * 100) / 100;
        const txn = await Transaction.create({ user: user._id, stockSymbol: holding.stockSymbol, quantity: shares, price: parsed.perShare, tradeValue: amount, orderType: "Dividend", note: `Dividend ₹${parsed.perShare} per share` });
        await User.updateOne({ _id: user._id }, { $inc: { walletBalance: amount }, $push: { transactions: txn._id } });
        await CorporateCredit.updateOne({ _id: credit._id }, { amount });
        return { kind: "Dividend", amount };
    }
    const added = Math.floor(shares * parsed.factor) - shares;
    if (added < 1) return null;
    // same money invested, more shares: the average price per share drops
    await Stock.updateOne({ _id: holding._id }, { $inc: { quantity: added } });
    const label = parsed.kind === "Bonus" ? `Bonus shares (${purpose.trim()})` : `Stock split ×${Math.round(parsed.factor * 100) / 100}`;
    const txn = await Transaction.create({ user: user._id, stockSymbol: holding.stockSymbol, quantity: added, price: 0, tradeValue: 0, orderType: parsed.kind, note: label });
    await User.updateOne({ _id: user._id }, { $push: { transactions: txn._id } });
    await CorporateCredit.updateOne({ _id: credit._id }, { newShares: added });
    return { kind: parsed.kind, added };
}

async function runCorporateActions({ today = ymd(ist()), actionsBySymbol } = {}) {
    const users = await User.find({ "portfolio.0": { $exists: true } }).select("_id portfolio").populate("portfolio");
    // NSE symbols only (US stocks' dividends aren't tracked yet)
    const symbols = [...new Set(users.flatMap((u) => u.portfolio.map((h) => h.stockSymbol)))].filter((s) => !/\.US$/.test(s));
    if (!symbols.length) return { applied: 0 };
    let actions = actionsBySymbol;
    if (!actions) {
        actions = {};
        for (let i = 0; i < symbols.length; i += 40) {
            const chunk = symbols.slice(i, i + 40);
            try {
                Object.assign(actions, await (await fetch(`${PY_URL}/market/stock/actions?symbols=${encodeURIComponent(chunk.join(","))}`)).json());
            } catch (e) { /* NSE down: try next run */ }
        }
    }
    const from = new Date(new Date(`${today}T00:00:00Z`).getTime() - LOOKBACK_DAYS * 86400000).toISOString().slice(0, 10);
    const lower = from > START ? from : START;
    let applied = 0;
    for (const user of users) {
        for (const holding of user.portfolio) {
            for (const a of actions[holding.stockSymbol] || []) {
                const ex = exDate(a.date);
                if (!ex || ex < lower || ex > today) continue;
                const parsed = parsePurpose(a.purpose);
                if (!parsed) continue;
                if (await applyOne(user, holding, ex, a.purpose, parsed)) applied++;
            }
        }
    }
    return { applied };
}

module.exports = { runCorporateActions, parsePurpose, exDate };
