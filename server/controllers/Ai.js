// AI features: "In plain words" stock card (shared, cached per day) and Ask Vee chat (per-user daily limit).
const User = require("../models/User");
const AiCache = require("../models/AiCache");
const { chat, AiError } = require("../services/ai");
const { PY_URL, ist, ymd } = require("../services/market");

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 20);
const today = () => ymd(ist());
const rs = (n) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const fail = (res, e) => {
    if (e instanceof AiError) return res.status(e.status).json({ success: false, code: e.code, message: e.message, toastMessage: e.message, retryAfter: e.retryAfter });
    console.error("AI failed", e);
    return res.status(500).json({ success: false, code: "failed", message: "The AI couldn't answer this time. Try again in a moment." });
};

// counts one AI call against the user's daily allowance; throws a friendly error when used up
async function useAllowance(userId) {
    const day = today();
    const u = await User.findById(userId).select("aiUsage");
    const used = u.aiUsage && u.aiUsage.day === day ? u.aiUsage.count : 0;
    if (used >= DAILY_LIMIT) throw new AiError("user_limit", `You've used your ${DAILY_LIMIT} free AI questions for today. They reset at midnight.`, 429);
    await User.updateOne({ _id: userId }, { aiUsage: { day, count: used + 1 } });
    return DAILY_LIMIT - used - 1;
}
// give the question back when the AI itself failed
const refund = (userId) => User.updateOne({ _id: userId, "aiUsage.day": today(), "aiUsage.count": { $gt: 0 } }, { $inc: { "aiUsage.count": -1 } }).catch(() => {});
const ensureConfigured = () => { if (!process.env.GROQ_API_KEY) throw new AiError("not_configured", "AI isn't set up on this server yet.", 503); };

const SAFETY = "This is StockVoyager, a learning app where people trade with virtual money. You explain and teach. Never tell the user to buy, sell or hold a specific stock, and never predict prices. Keep facts to the data given; if something isn't in the data, say you don't know.";

exports.explain = async (req, res) => {
    try {
        const sym = String(req.params.symbol || "").toUpperCase();
        if (!/^[A-Z0-9&-]{1,20}(\.US)?$/.test(sym)) return res.status(400).json({ success: false, message: "Unknown stock" });
        const key = `explain:${sym}:${today()}`;
        const hit = await AiCache.findOne({ key });
        if (hit) return res.json({ success: true, cached: true, ...hit.data });

        const us = sym.endsWith(".US");
        const url = us ? `${PY_URL}/market/world/us/${encodeURIComponent(sym)}/profile` : `${PY_URL}/market/stock/${encodeURIComponent(sym)}/profile`;
        const p = await (await fetch(url, { signal: AbortSignal.timeout(20000) })).json();
        const facts = us ? {
            company: p.profile, metrics: p.metrics, price: p.quote && { usd: p.quote.usd, dayChangePct: p.quote.pChange },
            news: (p.news || []).slice(0, 6).map((n) => n.title),
        } : {
            company: { name: p.quote?.companyName, industry: p.quote?.industry, sector: p.quote?.sector, about: p.about?.text?.slice(0, 600), marketCap: p.quote?.marketCap },
            price: { last: p.quote?.lastPrice, dayChangePct: p.quote?.pChange, weekHigh52: p.quote?.weekHigh, weekLow52: p.quote?.weekLow, pe: p.quote?.pe, sectorPe: p.quote?.sectorPe },
            returns: p.returns,
            quarterlyResults: (p.results || []).slice(0, 5),
            promoterHolding: (p.shareholding || []).slice(-3),
            corporateActions: (p.actions || []).slice(0, 4),
            news: (p.news || []).slice(0, 6).map((n) => n.title),
        };
        ensureConfigured();
        await useAllowance(req.user.id);
        let out;
        try { out = await chat([
            { role: "system", content: `${SAFETY} Write for a beginner in simple English. Reply as JSON: {"about": "2 short sentences on what the company does and how it earns", "strengths": [{"title": "max 6 words", "detail": "1 sentence with a number from the data"}], "watch": [same shape]}. Give exactly 3 strengths and 3 watch-outs.` },
            { role: "user", content: `Stock ${sym}. Data: ${JSON.stringify(facts)}` },
        ], { json: true, maxTokens: 600 }); } catch (e) { await refund(req.user.id); throw e; }
        const clean = (a) => (Array.isArray(a) ? a : []).slice(0, 3).map((x) => ({ title: String(x.title || "").slice(0, 80), detail: String(x.detail || "").slice(0, 240) })).filter((x) => x.title);
        const data = { about: String(out.about || "").slice(0, 500), strengths: clean(out.strengths), watch: clean(out.watch), at: new Date() };
        await AiCache.updateOne({ key }, { $set: { data } }, { upsert: true });
        return res.json({ success: true, cached: false, ...data });
    } catch (e) {
        return fail(res, e);
    }
};

// Everything Vee knows about this user: cash, holdings with live prices, recent trades, watchlist, goals.
async function userContext(userId) {
    const u = await User.findById(userId).populate("portfolio").populate("transactions");
    const syms = u.portfolio.map((h) => h.stockSymbol);
    let quotes = {};
    if (syms.length) {
        try {
            quotes = await (await fetch(`${PY_URL}/market/quotes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ symbols: syms }) })).json();
        } catch (e) { /* prices optional */ }
    }
    const holdings = u.portfolio.map((h) => {
        const q = quotes[h.stockSymbol];
        const value = q ? q.lastPrice * h.quantity : null;
        return { symbol: h.stockSymbol, qty: h.quantity, invested: Math.round(h.buy_cost), avgPrice: +(h.buy_cost / h.quantity).toFixed(2), lastPrice: q?.lastPrice, value: value && Math.round(value), pnl: value && Math.round(value - h.buy_cost), dayChangePct: q?.pChange };
    });
    const invested = holdings.reduce((a, h) => a + h.invested, 0);
    const value = holdings.reduce((a, h) => a + (h.value ?? h.invested), 0);
    return {
        name: u.firstName,
        cash: Math.round(u.walletBalance),
        holdingsValue: Math.round(value), invested: Math.round(invested), totalPnl: Math.round(value - invested),
        netWorth: Math.round(u.walletBalance + (u.ipoBlocked || 0) + value),
        holdings,
        recentTrades: [...u.transactions].sort((a, b) => b.orderDate - a.orderDate).slice(0, 10)
            .map((t) => ({ type: t.orderType, symbol: t.stockSymbol, qty: t.quantity, price: t.price, date: t.orderDate.toISOString().slice(0, 10), charges: t.charges })),
        watchlist: [...new Set([...(u.watchList || []), ...(u.watchlists || []).flatMap((l) => l.symbols)])].slice(0, 20),
        goals: (u.goals || []).map((g) => ({ name: g.name, target: g.target, by: g.by.toISOString().slice(0, 10) })),
        credits: u.credits,
    };
}

exports.chat = async (req, res) => {
    try {
        const msgs = (Array.isArray(req.body.messages) ? req.body.messages : [])
            .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
            .slice(-10).map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));
        if (!msgs.length || msgs[msgs.length - 1].role !== "user") return res.status(400).json({ success: false, message: "Ask a question first." });
        ensureConfigured();
        const left = await useAllowance(req.user.id);
        const ctx = await userContext(req.user.id);
        let answer;
        try { answer = await chat([
            { role: "system", content: `You are Vee, the friendly guide inside StockVoyager. ${SAFETY}
Language: reply in the same language and script the user writes in. If they write Hindi in English letters (Hinglish, like "mera portfolio kaisa hai"), reply in Hinglish in English letters, never in Devanagari. Example: user "mera loss kitna hai?" -> "Aapka total loss abhi ₹2,898 hai. Sabse zyada TCS mein: ₹1,136." Use Devanagari only if they write in Devanagari.
Length: under 100 words. Short lines. Plain text only: no markdown, no asterisks, no headings, no tables. Use "- " for a short list.
Use ₹ and Indian number style (lakh, crore). Explain money words with the user's own stocks as examples when it helps.
If asked whether to buy, sell or hold something, say you can't decide that for them, then list 2-3 things they could check. Don't say an action "could be okay" or "might be good".
Today is ${today()}. The user's account (virtual money, live prices): ${JSON.stringify(ctx)}` },
            ...msgs,
        ], { maxTokens: 350, temperature: 0.4 }); } catch (e) { await refund(req.user.id); throw e; }
        return res.json({ success: true, answer, left });
    } catch (e) {
        return fail(res, e);
    }
};

exports.status = async (req, res) => {
    const u = await User.findById(req.user.id).select("aiUsage");
    const used = u.aiUsage && u.aiUsage.day === today() ? u.aiUsage.count : 0;
    return res.json({ success: true, enabled: !!process.env.GROQ_API_KEY, left: Math.max(0, DAILY_LIMIT - used), limit: DAILY_LIMIT });
};
