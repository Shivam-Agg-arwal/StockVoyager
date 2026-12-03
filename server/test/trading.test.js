// API tests for the money rules: trades, charges, queued orders, IPOs and dividends.
// Uses a separate database (stockvoyager_test) and a fake price server, so real data is never touched.
// Run: npm test   (needs the local MongoDB running)
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");

// ---- fake Python market server ----
const PRICES = { TCS: 2500, ITC: 300, INFY: 1500, NEWCO: 120, "AAPL.US": 32000 };
let ipoFeed = { current: [], upcoming: [], recent: [] };
let aiMode = "ok";
const py = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
        res.setHeader("Content-Type", "application/json");
        if (req.url.startsWith("/market/quotes")) {
            const { symbols = [] } = JSON.parse(body || "{}");
            return res.end(JSON.stringify(Object.fromEntries(symbols.filter((s) => PRICES[s]).map((s) => [s, { symbol: s, lastPrice: PRICES[s] }]))));
        }
        if (req.url.startsWith("/market/holidays")) return res.end(JSON.stringify({ holidays: [] }));
        if (req.url.startsWith("/market/ipos")) return res.end(JSON.stringify(ipoFeed));
        if (req.url.startsWith("/market/stock/actions")) return res.end("{}");
        if (req.url.startsWith("/ai")) {  // fake Groq
            if (aiMode === "quota") { res.statusCode = 429; res.setHeader("retry-after", "120"); return res.end('{"error":{"message":"Rate limit reached: requests per minute"}}'); }
            if (aiMode === "daily") { res.statusCode = 429; return res.end('{"error":{"message":"Rate limit reached for tokens per day (TPD)"}}'); }
            const content = aiMode === "offtopic" ? '{"topic":"off_topic","lang":"en","answer":""}' : '{"topic":"finance","lang":"en","answer":"Your portfolio is up."}';
            return res.end(JSON.stringify({ choices: [{ message: { content } }] }));
        }
        res.statusCode = 404; res.end("{}");
    });
});

let server, base, mongoose, User, Profile, Order, Transaction, jwt;
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(new Date(`${d}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

before(async () => {
    await new Promise((r) => py.listen(0, r));
    process.env.PY_URL = `http://127.0.0.1:${py.address().port}`;
    process.env.GROQ_API_URL = `http://127.0.0.1:${py.address().port}/ai`;
    require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
    process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";
    // tests must never send real email
    delete process.env.MAIL_HOST;
    const url = (process.env.TEST_DATABASE_URL || "mongodb://127.0.0.1:27017/") .replace(/\/[^/]*$/, "/") + "stockvoyager_test";
    mongoose = require("mongoose");
    await mongoose.connect(url);
    await mongoose.connection.db.dropDatabase();
    User = require("../models/User"); Profile = require("../models/Profile"); Order = require("../models/Order"); Transaction = require("../models/Transaction");
    jwt = require("jsonwebtoken");
    const app = require("../app");
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
    server.close(); py.close();
});

beforeEach(() => { process.env.MARKET_FORCE = "open"; });

let n = 0;
async function newUser(extra = {}) {
    const profile = await Profile.create({});
    const u = await User.create({ firstName: "Test", lastName: "User", emailID: `u${++n}@stockvoyager.test`, password: "x", additionalDetails: profile._id, image: "x", ...extra });
    const token = jwt.sign({ id: u._id, email: u.emailID }, process.env.JWT_SECRET);
    const call = async (method, p, body) => {
        const r = await fetch(base + p, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined });
        return { status: r.status, body: await r.json() };
    };
    return { u, call, reload: () => User.findById(u._id).populate("portfolio") };
}
const holding = (u, s) => u.portfolio.find((h) => h.stockSymbol === s);

test("buy takes price from the server and adds charges", async () => {
    const { call, reload } = await newUser();
    const r = await call("POST", "/stock/buyStock", { symbol: "TCS", quantity: 4, cprice: 1 });
    assert.equal(r.status, 200);
    // ₹10,000 trade: brokerage 10, STT 10, exchange 0.30, SEBI 0.01, GST 1.86, stamp 1.50
    assert.equal(r.body.charges, 23.67);
    const u = await reload();
    assert.equal(u.walletBalance, 1000000 - 10000 - 23.67);
    assert.equal(holding(u, "TCS").quantity, 4);
});

test("charges match the frontend calculator", async () => {
    const server = require("../services/charges");
    const web = await import(path.join(__dirname, "..", "..", "src", "utils", "charges.js"));
    for (const v of [500, 9999, 123456.78, 2500000]) for (const side of ["Buy", "Sell"]) {
        assert.deepEqual(server.computeCharges(side, v), web.computeCharges(side, v));
    }
});

test("beginner mode trades without charges", async () => {
    const { call, reload } = await newUser({ chargesOn: false });
    const r = await call("POST", "/stock/buyStock", { symbol: "ITC", quantity: 10 });
    assert.equal(r.body.charges, 0);
    assert.equal((await reload()).walletBalance, 1000000 - 3000);
});

test("rejects bad quantities and buying beyond cash", async () => {
    const { call } = await newUser({ walletBalance: 1000 });
    for (const quantity of [0, -1, 1.5, "abc"]) assert.equal((await call("POST", "/stock/buyStock", { symbol: "ITC", quantity })).status, 400);
    const r = await call("POST", "/stock/buyStock", { symbol: "ITC", quantity: 4 });
    assert.equal(r.status, 400);
    assert.match(r.body.toastMessage, /Not enough virtual cash/);
});

test("can't sell more than you hold; selling all removes the holding", async () => {
    const { call, reload } = await newUser({ chargesOn: false });
    await call("POST", "/stock/buyStock", { symbol: "INFY", quantity: 3 });
    assert.equal((await call("POST", "/stock/sellStock", { symbol: "INFY", quantity: 4 })).status, 400);
    assert.equal((await call("POST", "/stock/sellStock", { symbol: "TCS", quantity: 1 })).status, 400);
    PRICES.INFY = 1600;
    const r = await call("POST", "/stock/sellStock", { symbol: "INFY", quantity: 3 });
    PRICES.INFY = 1500;
    assert.equal(r.status, 200);
    assert.match(r.body.toastMessage, /profit ₹300\.00/);
    const u = await reload();
    assert.equal(holding(u, "INFY"), undefined);
    assert.equal(u.walletBalance, 1000000 + 300);
});

test("market closed: orders queue, cash is set aside, and they fill at the open", async () => {
    const { call, reload } = await newUser({ walletBalance: 10000, chargesOn: false });
    process.env.MARKET_FORCE = "closed";
    const a = await call("POST", "/stock/buyStock", { symbol: "TCS", quantity: 3 });
    assert.equal(a.body.queued, true);
    // ₹7,500 is set aside, so a second ₹5,000 order doesn't fit in the ₹2,500 left
    const b = await call("POST", "/stock/buyStock", { symbol: "TCS", quantity: 2 });
    assert.equal(b.status, 400);
    const list = await call("GET", "/stock/orders");
    assert.equal(list.body.blocked, 7500);
    assert.equal(list.body.market.open, false);
    assert.equal((await reload()).walletBalance, 10000); // nothing moves until the fill

    process.env.MARKET_FORCE = "open";
    const { fillPending } = require("../services/orders");
    const r = await fillPending();
    assert.ok(r.filled >= 1);
    const u = await reload();
    assert.equal(holding(u, "TCS").quantity, 3);
    assert.equal(u.walletBalance, 2500);
    const o = await Order.findById(a.body.order._id);
    assert.equal(o.status, "filled");
});

test("queued sells can't promise the same shares twice; cancel works once", async () => {
    const { call } = await newUser({ chargesOn: false });
    await call("POST", "/stock/buyStock", { symbol: "ITC", quantity: 5 });
    process.env.MARKET_FORCE = "closed";
    const a = await call("POST", "/stock/sellStock", { symbol: "ITC", quantity: 4 });
    assert.equal(a.body.queued, true);
    assert.equal((await call("POST", "/stock/sellStock", { symbol: "ITC", quantity: 2 })).status, 400);
    assert.equal((await call("POST", `/stock/orders/${a.body.order._id}/cancel`)).status, 200);
    assert.equal((await call("POST", `/stock/orders/${a.body.order._id}/cancel`)).status, 404);
    assert.equal((await call("POST", "/stock/sellStock", { symbol: "ITC", quantity: 5 })).body.queued, true);
});

test("a queued buy fails cleanly if the price jumps past your cash", async () => {
    const { call, reload } = await newUser({ walletBalance: 3100, chargesOn: false });
    process.env.MARKET_FORCE = "closed";
    const a = await call("POST", "/stock/buyStock", { symbol: "ITC", quantity: 10 });
    assert.equal(a.body.queued, true);
    PRICES.ITC = 400;
    process.env.MARKET_FORCE = "open";
    await require("../services/orders").fillPending();
    PRICES.ITC = 300;
    const o = await Order.findById(a.body.order._id);
    assert.equal(o.status, "failed");
    assert.match(o.reason, /Not enough virtual cash/);
    assert.equal((await reload()).walletBalance, 3100);
});

test("you can only cancel your own orders", async () => {
    const alice = await newUser();
    const bob = await newUser();
    process.env.MARKET_FORCE = "closed";
    const a = await alice.call("POST", "/stock/buyStock", { symbol: "ITC", quantity: 1 });
    assert.equal((await bob.call("POST", `/stock/orders/${a.body.order._id}/cancel`)).status, 404);
});

test("IPO: apply blocks money, lottery refunds, listing credits shares", async () => {
    const t = today();
    ipoFeed = { current: [{ symbol: "NEWCO", company: "NewCo Ltd", low: 110, high: 120, start: shift(t, -1), end: t, subscription: 4 }], upcoming: [], recent: [] };
    const { call, reload } = await newUser();
    const r = await call("POST", "/ipo/apply", { symbol: "NEWCO", lots: 3 });
    assert.equal(r.status, 200);
    const app = r.body.application;
    assert.equal(app.lotSize, 125); // ceil(15000 / 120)
    assert.equal(app.amount, 3 * 125 * 120);
    assert.equal((await call("POST", "/ipo/apply", { symbol: "NEWCO", lots: 1 })).status, 400);
    let u = await reload();
    assert.equal(u.walletBalance, 1000000 - 45000);
    assert.equal(u.ipoBlocked, 45000);

    const ipo = require("../services/ipo");
    const { IpoIssue, IpoApplication } = require("../models/Ipo");
    await ipo.processIpos({ today: shift(t, 1), rand: () => 0.1 }); // 4× subscribed: chance 25%, 0.1 wins 1 lot
    let a = await IpoApplication.findById(app._id);
    assert.equal(a.status, "allotted");
    assert.equal(a.allottedShares, 125);
    u = await reload();
    assert.equal(u.walletBalance, 1000000 - 15000);
    assert.equal(u.ipoBlocked, 15000);

    await IpoIssue.updateOne({ symbol: "NEWCO" }, { listingDate: shift(t, 2), issuePrice: 120 });
    await ipo.processIpos({ today: shift(t, 2) });
    a = await IpoApplication.findById(app._id);
    assert.equal(a.status, "listed");
    u = await reload();
    assert.equal(holding(u, "NEWCO").quantity, 125);
    assert.equal(u.ipoBlocked, 0);
    assert.equal(u.walletBalance, 1000000 - 15000);
});

test("dividends are paid once, only on shares held before the ex-date", async () => {
    const { call, reload } = await newUser({ chargesOn: false });
    await call("POST", "/stock/buyStock", { symbol: "ITC", quantity: 10 });
    // pretend 4 of them were bought before the ex-date and 6 after
    const { runCorporateActions } = require("../services/corporate");
    const t = today();
    const before = await reload();
    const buy = await Transaction.findOne({ user: before._id, orderType: "Buy" });
    await Transaction.updateOne({ _id: buy._id }, { quantity: 6 });
    await Transaction.create({ user: before._id, stockSymbol: "ITC", quantity: 4, price: 300, tradeValue: 1200, orderType: "Buy", orderDate: new Date(Date.now() - 5 * 86400000) });
    const exd = new Date(); const ex = `${String(exd.getDate()).padStart(2, "0")}-${exd.toLocaleString("en-US", { month: "short" })}-${exd.getFullYear()}`;
    const actions = { ITC: [{ date: ex, purpose: "Dividend - Rs 8 Per Share" }] };
    process.env.CORP_ACTIONS_FROM = "2000-01-01";
    const r1 = await runCorporateActions({ today: t, actionsBySymbol: actions });
    const r2 = await runCorporateActions({ today: t, actionsBySymbol: actions });
    assert.ok(r1.applied >= 1);
    assert.equal(r2.applied, 0);
    const u = await reload();
    assert.equal(u.walletBalance, before.walletBalance + 4 * 8);
});

test("you can't delete someone else's transaction", async () => {
    const alice = await newUser();
    const bob = await newUser();
    await alice.call("POST", "/stock/buyStock", { symbol: "ITC", quantity: 1 });
    const t = await Transaction.findOne({ user: alice.u._id });
    await bob.call("POST", "/transaction/deleteTransaction", { transactionID: String(t._id) });
    assert.ok(await Transaction.findById(t._id), "transaction should still exist");
});

test("US stocks: AAPL.US trades in rupees with currency-conversion charges", async () => {
    const { call, reload } = await newUser();
    const r = await call("POST", "/stock/buyStock", { symbol: "AAPL.US", quantity: 2 });
    assert.equal(r.status, 200);
    // ₹64,000: conversion 0.5% = 320, GST 18% on it = 57.60; no STT or stamp duty
    assert.equal(r.body.charges, 377.6);
    const u = await reload();
    assert.equal(holding(u, "AAPL.US").quantity, 2);
    assert.equal((await call("POST", "/stock/buyStock", { symbol: "AAPL.USA", quantity: 1 })).status, 400);
});

test("US market clock follows New York hours", () => {
    delete process.env.MARKET_FORCE;
    const { usClock } = require("../services/market");
    assert.equal(usClock(new Date("2026-12-03T15:00:00Z")).open, true);   // 10:00 New York, Thursday
    assert.equal(usClock(new Date("2026-12-03T22:00:00Z")).open, false);  // 17:00 New York
    assert.equal(usClock(new Date("2026-12-05T15:00:00Z")).open, false);  // Saturday
    assert.equal(usClock(new Date("2026-12-05T15:00:00Z")).nextOpen.toISOString(), "2026-12-07T14:30:00.000Z");
});

test("AI chat: answers, counts the daily allowance, explains quota errors, and refunds failures", async () => {
    const saved = process.env.GROQ_API_KEY;
    delete process.env.GROQ_API_KEY;
    const { call, u } = await newUser();
    const ask = () => call("POST", "/ai/chat", { messages: [{ role: "user", content: "How am I doing?" }] });
    let r = await ask();
    assert.equal(r.body.code, "not_configured");

    process.env.GROQ_API_KEY = "test-key";
    aiMode = "ok";
    r = await ask();
    assert.equal(r.status, 200);
    assert.equal(r.body.answer, "Your portfolio is up.");
    assert.equal(r.body.left, 19);

    aiMode = "quota";
    r = await ask();
    assert.equal(r.status, 429);
    assert.match(r.body.message, /Try again in 2 minutes/);
    aiMode = "daily";
    r = await ask();
    assert.match(r.body.message, /used up.*tomorrow/);
    // failed calls don't use up the user's questions
    assert.equal((await call("GET", "/ai/status")).body.left, 19);

    // off-topic questions get a fixed reply and don't use a question
    aiMode = "offtopic";
    r = await ask();
    assert.equal(r.body.offTopic, true);
    assert.match(r.body.answer, /only help with money and investing/);
    assert.equal((await call("GET", "/ai/status")).body.left, 19);

    aiMode = "ok";
    await User.updateOne({ _id: u._id }, { "aiUsage.count": 20 });
    r = await ask();
    assert.equal(r.body.code, "user_limit");
    if (saved) process.env.GROQ_API_KEY = saved; else delete process.env.GROQ_API_KEY;
});

test("capital gains: FIFO lots, STCG 20%, LTCG 12.5% above ₹1.25 lakh, losses set off", () => {
    const { matchLots, yearSummary, fyOf } = require("../services/tax");
    const d = (s) => new Date(s + "T10:00:00+05:30");
    const buy = (sym, qty, value, date) => ({ stockSymbol: sym, quantity: qty, tradeValue: value, orderType: "Buy", orderDate: d(date), charges: 0 });
    const sell = (sym, qty, value, date) => ({ stockSymbol: sym, quantity: qty, tradeValue: value, orderType: "Sell", orderDate: d(date), charges: 0 });
    const txns = [
        buy("TCS", 100, 200000, "2025-01-10"),   // ₹2,000 each, held > 1 year when sold
        buy("TCS", 100, 300000, "2026-06-01"),   // ₹3,000 each, short term
        sell("TCS", 150, 525000, "2026-11-20"),  // ₹3,500 each: FIFO takes 100 old + 50 new
        buy("ITC", 10, 4000, "2026-07-01"),
        sell("ITC", 10, 3000, "2026-08-01"),     // short-term loss ₹1,000
    ];
    const { realised, lots } = matchLots(txns);
    assert.equal(realised.filter((e) => e.symbol === "TCS" && e.term === "long")[0].gain, 150000);
    assert.equal(realised.filter((e) => e.symbol === "TCS" && e.term === "short")[0].gain, 25000);
    assert.equal(lots.TCS[0].qty, 50);
    const y = yearSummary(realised, fyOf(d("2026-12-01")));
    assert.equal(y.stcg, 24000);              // 25,000 gain − 1,000 loss
    assert.equal(y.ltcg, 150000);
    assert.equal(y.taxableLtcg, 25000);       // above the ₹1.25 lakh exemption
    assert.equal(y.stcgTax, 4800);            // 20%
    assert.equal(y.ltcgTax, 3125);            // 12.5%
    assert.equal(y.totalTax, 8242);           // + 4% cess
});

test("security: no password hash, reset token or OTP ever reaches the browser", async () => {
    const OTP = require("../models/OTP");
    const { u, call } = await newUser();
    await User.updateOne({ _id: u._id }, { token: "x".repeat(36), expirationTime: new Date(Date.now() + 60000) });
    const me = await call("GET", "/me");
    assert.equal(me.body.data.password, undefined);
    assert.equal(me.body.data.token, undefined);

    const post = async (p, body) => { const r = await fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
    // forgot password: same answer for real and unknown emails, and no user data
    const a = await post("/auth/resetPasswordToken", { email: u.emailID });
    const b = await post("/auth/resetPasswordToken", { email: "nobody@stockvoyager.test" });
    assert.equal(a.body.toastMessage, b.body.toastMessage);
    assert.equal(JSON.stringify(a.body).includes("password"), false);
    assert.equal(a.body.updatedUser, undefined);
    // a missing or null token must never match an account
    for (const token of [undefined, null, ""]) {
        const r = await post("/auth/resetPassword", { token, password: "hacked-password-1", confirmPassword: "hacked-password-1" });
        assert.equal(r.status, 400);
    }
    // sign-up code is emailed, not returned
    const o = await post("/auth/sendOTP", { email: "fresh-signup@stockvoyager.test" });
    assert.equal(o.body.otp, undefined);
    assert.ok(await OTP.findOne({ email: "fresh-signup@stockvoyager.test" }));
    // asking again right away doesn't create (and email) a second code
    await post("/auth/sendOTP", { email: "fresh-signup@stockvoyager.test" });
    assert.equal(await OTP.countDocuments({ email: "fresh-signup@stockvoyager.test" }), 1);
});
