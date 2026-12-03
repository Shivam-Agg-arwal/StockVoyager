const User = require("../models/User");

// Same shape the login and trade endpoints return, so the client can drop it straight into its store.
const loadUser = (id) =>
    User.findById(id)
        .select("-password")
        .populate("additionalDetails")
        .populate("portfolio")
        .populate("transactions")
        .populate("portfolioGraph");

const ok = async (res, userId, toastMessage) => {
    const data = await loadUser(userId);
    return res.status(200).json({ success: true, toastMessage, data });
};

const fail = (res, status, toastMessage, error) =>
    res.status(status).json({ success: false, toastMessage, message: toastMessage, error: error && error.message });

const cleanSymbol = (s) => String(s || "").trim().toUpperCase().slice(0, 20);

// GET /me
exports.getMe = async (req, res) => {
    try {
        const data = await loadUser(req.user.id);
        if (!data) return fail(res, 404, "Account not found. Log in again.");
        return res.status(200).json({ success: true, data });
    } catch (e) {
        return fail(res, 500, "Could not load your account", e);
    }
};

// POST /me/credits { amount, reason }
// Games award at most 10 credits per finished round.
const GAMES = ["quiz", "whoGetsMore", "wordSearch", "speedyMath", "checklist"];
exports.addCredits = async (req, res) => {
    try {
        const amount = Math.max(0, Math.min(10, Math.round(Number(req.body.amount) || 0)));
        const reason = GAMES.includes(req.body.reason) ? req.body.reason : null;
        const update = { $inc: { credits: amount } };
        if (reason) {
            update.$addToSet = { achievements: reason };
            update.$push = { creditLog: { $each: [{ amount, reason, at: new Date() }], $slice: -500 } };
        }
        await User.findByIdAndUpdate(req.user.id, update);
        return ok(res, req.user.id, amount ? `+${amount} credits` : undefined);
    } catch (e) {
        return fail(res, 500, "Could not add credits", e);
    }
};

// Watchlists ------------------------------------------------------------

exports.createWatchlist = async (req, res) => {
    try {
        const name = String(req.body.name || "").trim().slice(0, 30);
        if (!name) return fail(res, 400, "Give the list a name");
        const user = await User.findById(req.user.id);
        if (user.watchlists.length >= 8) return fail(res, 400, "You can have up to 8 extra lists");
        user.watchlists.push({ name, symbols: [] });
        await user.save();
        return ok(res, req.user.id, `Created "${name}"`);
    } catch (e) {
        return fail(res, 500, "Could not create the list", e);
    }
};

exports.renameWatchlist = async (req, res) => {
    try {
        const name = String(req.body.name || "").trim().slice(0, 30);
        if (!name) return fail(res, 400, "Give the list a name");
        await User.updateOne(
            { _id: req.user.id, "watchlists._id": req.body.listId },
            { $set: { "watchlists.$.name": name } }
        );
        return ok(res, req.user.id, "List renamed");
    } catch (e) {
        return fail(res, 500, "Could not rename the list", e);
    }
};

exports.deleteWatchlist = async (req, res) => {
    try {
        await User.findByIdAndUpdate(req.user.id, { $pull: { watchlists: { _id: req.body.listId } } });
        return ok(res, req.user.id, "List deleted");
    } catch (e) {
        return fail(res, 500, "Could not delete the list", e);
    }
};

// listId "default" means the original watchList array
exports.addToList = async (req, res) => {
    try {
        const symbol = cleanSymbol(req.body.symbol);
        if (!symbol) return fail(res, 400, "Pick a stock to add");
        if (req.body.listId === "default") {
            await User.findByIdAndUpdate(req.user.id, { $addToSet: { watchList: symbol } });
        } else {
            await User.updateOne(
                { _id: req.user.id, "watchlists._id": req.body.listId },
                { $addToSet: { "watchlists.$.symbols": symbol } }
            );
        }
        return ok(res, req.user.id, `${symbol} added`);
    } catch (e) {
        return fail(res, 500, "Could not add the stock", e);
    }
};

exports.removeFromList = async (req, res) => {
    try {
        const symbol = cleanSymbol(req.body.symbol);
        if (req.body.listId === "default") {
            await User.findByIdAndUpdate(req.user.id, { $pull: { watchList: symbol } });
        } else {
            await User.updateOne(
                { _id: req.user.id, "watchlists._id": req.body.listId },
                { $pull: { "watchlists.$.symbols": symbol } }
            );
        }
        return ok(res, req.user.id, `${symbol} removed`);
    } catch (e) {
        return fail(res, 500, "Could not remove the stock", e);
    }
};

// Price alerts ----------------------------------------------------------

exports.addAlert = async (req, res) => {
    try {
        const symbol = cleanSymbol(req.body.symbol);
        const target = Number(req.body.target);
        const direction = req.body.direction === "below" ? "below" : "above";
        if (!symbol || !(target > 0)) return fail(res, 400, "Enter a target price above ₹0");
        const user = await User.findById(req.user.id);
        // one active alert per stock: replace the old one
        user.priceAlerts = user.priceAlerts.filter((a) => a.symbol !== symbol);
        user.priceAlerts.push({ symbol, target, direction });
        await user.save();
        return ok(res, req.user.id, `Alert set: ${symbol} ${direction} ₹${target}`);
    } catch (e) {
        return fail(res, 500, "Could not set the alert", e);
    }
};

exports.removeAlert = async (req, res) => {
    try {
        await User.findByIdAndUpdate(req.user.id, { $pull: { priceAlerts: { _id: req.body.alertId } } });
        return ok(res, req.user.id, "Alert removed");
    } catch (e) {
        return fail(res, 500, "Could not remove the alert", e);
    }
};

exports.markAlertTriggered = async (req, res) => {
    try {
        await User.updateOne(
            { _id: req.user.id, "priceAlerts._id": req.body.alertId },
            { $set: { "priceAlerts.$.triggeredAt": new Date() } }
        );
        return ok(res, req.user.id);
    } catch (e) {
        return fail(res, 500, "Could not update the alert", e);
    }
};

// Saved quiz questions --------------------------------------------------

exports.toggleSavedQuestion = async (req, res) => {
    try {
        const id = Number(req.body.questionId);
        if (!Number.isFinite(id)) return fail(res, 400, "Unknown question");
        const user = await User.findById(req.user.id);
        const has = user.savedQuestions.includes(id);
        await User.findByIdAndUpdate(req.user.id, has ? { $pull: { savedQuestions: id } } : { $addToSet: { savedQuestions: id } });
        return ok(res, req.user.id, has ? "Removed from revision" : "Saved for revision");
    } catch (e) {
        return fail(res, 500, "Could not save the question", e);
    }
};

// Portfolio value history -------------------------------------------------
// Records { buying_value, curr_value } at most once every 6 hours so the wallet
// sparkline and the "you vs NIFTY" chart build up real history over time.
const PortfolioGraphReading = require("../models/PortfolioGraphReading");
exports.snapshot = async (req, res) => {
    try {
        const curr = Number(req.body.curr_value), buy = Number(req.body.buy_value);
        if (!Number.isFinite(curr) || !Number.isFinite(buy) || curr < 0 || buy < 0) return fail(res, 400, "Bad values");
        const user = await User.findById(req.user.id).populate("portfolioGraph");
        const last = user.portfolioGraph[user.portfolioGraph.length - 1];
        if (last && Date.now() - new Date(last.time).getTime() < 6 * 3600 * 1000) {
            return res.status(200).json({ success: true, skipped: true });
        }
        const reading = await PortfolioGraphReading.create({ buying_value: buy, curr_value: curr });
        await User.findByIdAndUpdate(req.user.id, { $push: { portfolioGraph: reading._id } });
        return ok(res, req.user.id);
    } catch (e) {
        return fail(res, 500, "Could not record portfolio value", e);
    }
};

// Settings ---------------------------------------------------------------
const bcrypt = require("bcryptjs");
const Profile = require("../models/Profile");
const Stock = require("../models/Stock");
const Transaction = require("../models/Transaction");
const Order = require("../models/Order");
const { IpoApplication } = require("../models/Ipo");
const CorporateCredit = require("../models/CorporateCredit");

// ST2: profile photo as a small cropped JPEG data URL (works without Cloudinary)
exports.setPhoto = async (req, res) => {
    try {
        const image = String(req.body.image || "");
        if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) return fail(res, 400, "That file isn't a supported image");
        if (image.length > 300 * 1024) return fail(res, 400, "That photo is too large. Try a smaller one.");
        await User.findByIdAndUpdate(req.user.id, { image });
        return ok(res, req.user.id, "Photo updated");
    } catch (e) {
        return fail(res, 500, "Could not update your photo", e);
    }
};

// A ready-made cartoon avatar (DiceBear) instead of a photo
const AVATAR_STYLES = ["notionists", "adventurer", "lorelei", "micah", "avataaars", "personas", "big-smile", "fun-emoji"];
exports.setAvatar = async (req, res) => {
    try {
        const style = String(req.body.style || "");
        const seed = String(req.body.seed || "");
        if (!AVATAR_STYLES.includes(style)) return fail(res, 400, "Pick one of the avatar styles");
        if (!/^[A-Za-z0-9-]{1,32}$/.test(seed)) return fail(res, 400, "That avatar isn't valid. Pick another.");
        const image = `https://api.dicebear.com/9.x/${style}/svg?seed=${seed}&radius=50&backgroundColor=dbe8ff,c7dbff,e3f0ff,d9f2ea,fdecd2,f3e4ff`;
        await User.findByIdAndUpdate(req.user.id, { image });
        return ok(res, req.user.id, "Avatar updated");
    } catch (e) {
        return fail(res, 500, "Could not update your avatar", e);
    }
};

exports.removePhoto = async (req, res) => {
    try {
        const u = await User.findById(req.user.id);
        u.image = `https://api.dicebear.com/8.x/initials/svg?seed=${encodeURIComponent(`${u.firstName} ${u.lastName}`)}`;
        await u.save();
        return ok(res, req.user.id, "Back to your initials");
    } catch (e) {
        return fail(res, 500, "Could not remove your photo", e);
    }
};

// ST3: start over with ₹10,00,000 and no holdings or history
exports.resetPractice = async (req, res) => {
    try {
        const u = await User.findById(req.user.id);
        await Promise.all([
            Stock.deleteMany({ _id: { $in: u.portfolio } }),
            Transaction.deleteMany({ _id: { $in: u.transactions } }),
            PortfolioGraphReading.deleteMany({ _id: { $in: u.portfolioGraph } }),
            Order.deleteMany({ user: u._id }),
            IpoApplication.deleteMany({ user: u._id }),
            CorporateCredit.deleteMany({ user: u._id }),
        ]);
        u.portfolio = []; u.transactions = []; u.portfolioGraph = [];
        u.walletBalance = 1000000; u.boughtAmt = 0; u.portfolioBalance = 0; u.ipoBlocked = 0;
        await u.save();
        return ok(res, req.user.id, "Fresh start: ₹10,00,000 and an empty portfolio");
    } catch (e) {
        return fail(res, 500, "Could not reset your practice money", e);
    }
};

// ST6: permanently delete the account and everything it owns
exports.deleteAccount = async (req, res) => {
    try {
        if (req.body.confirm !== "DELETE") return fail(res, 400, "Type DELETE to confirm");
        const u = await User.findById(req.user.id);
        if (!u) return fail(res, 404, "Account not found");
        const isDemo = /@demo\.stockvoyager\.local$/.test(u.emailID);
        if (!isDemo && !(await bcrypt.compare(String(req.body.password || ""), u.password))) return fail(res, 401, "That password isn't right");
        await Promise.all([
            Stock.deleteMany({ _id: { $in: u.portfolio } }),
            Transaction.deleteMany({ _id: { $in: u.transactions } }),
            PortfolioGraphReading.deleteMany({ _id: { $in: u.portfolioGraph } }),
            Profile.deleteOne({ _id: u.additionalDetails }),
            Order.deleteMany({ user: u._id }),
            IpoApplication.deleteMany({ user: u._id }),
            CorporateCredit.deleteMany({ user: u._id }),
        ]);
        await User.deleteOne({ _id: u._id });
        return res.status(200).json({ success: true, toastMessage: "Your account was deleted" });
    } catch (e) {
        return fail(res, 500, "Could not delete your account", e);
    }
};

// "People also watch" → most traded on StockVoyager over the last N days (all users)
exports.mostTraded = async (req, res) => {
    try {
        const days = Math.min(30, Math.max(1, Number(req.query.days) || 7));
        const since = new Date(Date.now() - days * 86400000);
        const rows = await Transaction.aggregate([
            { $match: { orderDate: { $gte: since }, orderType: { $in: ["Buy", "Sell"] } } },
            // demo accounts start with seeded trades; leave them out so real activity shows
            { $lookup: { from: "users", localField: "user", foreignField: "_id", as: "u", pipeline: [{ $project: { emailID: 1 } }] } },
            { $match: { "u.emailID": { $not: /@(demo\.stockvoyager\.local|[^@]+\.test)$/ } } },
            { $group: { _id: "$stockSymbol", trades: { $sum: 1 }, traders: { $addToSet: "$user" }, buys: { $sum: { $cond: [{ $eq: ["$orderType", "Buy"] }, 1, 0] } }, value: { $sum: "$tradeValue" } } },
            { $project: { _id: 0, symbol: "$_id", trades: 1, traders: { $size: "$traders" }, buys: 1, value: 1 } },
            { $sort: { traders: -1, trades: -1, value: -1 } },
            { $limit: Number(req.query.limit) || 5 },
        ]);
        return res.status(200).json({ success: true, days, data: rows });
    } catch (e) {
        return fail(res, 500, "Could not load most traded stocks", e);
    }
};


// Gaming Hub ---------------------------------------------------------------
const istDay = (d = new Date()) => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);

// One challenge per day, the same for everyone, rotating through the games.
const CHALLENGES = [
    { game: "quiz", min: 7, title: "Score 7 or more in the Financial Quiz", path: "/dashboard/gamingHub/financialQuiz" },
    { game: "speedyMath", min: 6, title: "Get 6+ right in Speedy Math", path: "/dashboard/gamingHub/speedyMath" },
    { game: "whoGetsMore", min: 8, title: "Call 4 of 5 duels in Who Gets More", path: "/dashboard/gamingHub/whoGetsMore" },
    { game: "wordSearch", min: 3, title: "Solve a Word Search puzzle", path: "/dashboard/gamingHub/wordSearch" },
];
const challengeFor = (day) => {
    const n = Math.floor(new Date(day + "T00:00:00Z").getTime() / 86400000);
    return { ...CHALLENGES[n % CHALLENGES.length], day, bonus: 5 };
};

function streakOf(log) {
    const days = new Set(log.map((e) => istDay(new Date(e.at))));
    let d = new Date(), streak = 0;
    if (!days.has(istDay(d))) d = new Date(d.getTime() - 86400000); // today not played yet: count up to yesterday
    while (days.has(istDay(d))) { streak++; d = new Date(d.getTime() - 86400000); }
    return { streak, playedToday: days.has(istDay()) };
}

exports.hub = async (req, res) => {
    try {
        const u = await User.findById(req.user.id).select("creditLog challengeClaims firstName lastName emailID");
        const today = istDay();
        const ch = challengeFor(today);
        const doneToday = u.creditLog.some((e) => e.reason === ch.game && e.amount >= ch.min && istDay(new Date(e.at)) === today);
        const best = {};
        u.creditLog.forEach((e) => { if (!best[e.reason] || e.amount > best[e.reason]) best[e.reason] = e.amount; });

        // weekly leaderboard: credits earned in the last 7 days (demo accounts left out)
        const since = new Date(Date.now() - 7 * 86400000);
        const rows = await User.aggregate([
            { $match: { emailID: { $not: /@(demo\.stockvoyager\.local|[^@]+\.test)$/ } } },
            { $project: { firstName: 1, lastName: 1, image: 1, log: { $filter: { input: "$creditLog", as: "e", cond: { $gte: ["$$e.at", since] } } } } },
            { $project: { firstName: 1, lastName: 1, image: 1, week: { $sum: "$log.amount" } } },
            { $match: { week: { $gt: 0 } } },
            { $sort: { week: -1 } },
        ]);
        const board = rows.map((r, i) => ({ rank: i + 1, name: `${r.firstName} ${(r.lastName || "").trim().charAt(0)}${r.lastName && r.lastName.trim() ? "." : ""}`, week: r.week, me: String(r._id) === String(u._id),
            // only cartoon avatars are shown to others (never uploaded photos)
            avatar: /^https:\/\/api\.dicebear\.com\//.test(r.image || "") && !/\/initials\//.test(r.image) ? r.image : null }));
        const mine = board.find((b) => b.me) || { rank: null, week: u.creditLog.filter((e) => e.at >= since).reduce((a, e) => a + e.amount, 0) };
        return res.status(200).json({
            success: true,
            data: {
                ...streakOf(u.creditLog),
                challenge: { ...ch, done: doneToday, claimed: u.challengeClaims.includes(today) },
                best,
                leaderboard: board.slice(0, 8),
                me: mine,
                players: board.length,
            },
        });
    } catch (e) {
        return fail(res, 500, "Could not load the Game Zone", e);
    }
};

exports.claimChallenge = async (req, res) => {
    try {
        const u = await User.findById(req.user.id);
        const today = istDay(), ch = challengeFor(today);
        if (u.challengeClaims.includes(today)) return fail(res, 400, "Today's bonus is already claimed");
        const done = u.creditLog.some((e) => e.reason === ch.game && e.amount >= ch.min && istDay(new Date(e.at)) === today);
        if (!done) return fail(res, 400, "Finish today's challenge first");
        u.challengeClaims.push(today);
        u.credits += ch.bonus;
        u.creditLog.push({ amount: ch.bonus, reason: "challenge", at: new Date() });
        await u.save();
        return ok(res, req.user.id, `+${ch.bonus} bonus credits`);
    } catch (e) {
        return fail(res, 500, "Could not claim the bonus", e);
    }
};


// Money goals ------------------------------------------------------------
exports.addGoal = async (req, res) => {
    try {
        const name = String(req.body.name || "").trim().slice(0, 40);
        const target = Math.round(Number(req.body.target));
        const by = new Date(req.body.by);
        if (!name) return fail(res, 400, "Give the goal a name");
        if (!(target >= 1000 && target <= 1e10)) return fail(res, 400, "Target must be at least ₹1,000");
        if (isNaN(by) || by <= new Date()) return fail(res, 400, "Pick a date in the future");
        const u = await User.findById(req.user.id).select("goals");
        if (u.goals.length >= 5) return fail(res, 400, "You can have up to 5 goals");
        u.goals.push({ name, target, by });
        await u.save();
        return ok(res, req.user.id, `Goal added: ${name}`);
    } catch (e) {
        return fail(res, 500, "Could not add the goal", e);
    }
};

exports.removeGoal = async (req, res) => {
    try {
        await User.updateOne({ _id: req.user.id }, { $pull: { goals: { _id: req.body.id } } });
        return ok(res, req.user.id, "Goal removed");
    } catch (e) {
        return fail(res, 500, "Could not remove the goal", e);
    }
};

// First-run tour and starter missions ---------------------------------------
exports.finishOnboarding = async (req, res) => {
    await User.updateOne({ _id: req.user.id }, { onboardedAt: new Date() });
    return ok(res, req.user.id);
};

const MISSION_REWARD = 5;
const MISSIONS = {
    first_trade: async (u) => (await Transaction.countDocuments({ user: u._id, orderType: "Buy" })) > 0,
    watchlist: async (u) => (u.watchlists || []).some((w) => w.symbols.length) || (u.watchList || []).length > 0,
    first_game: async (u) => (u.creditLog || []).some((e) => GAMES.includes(e.reason) && e.reason !== "checklist"),
    set_goal: async (u) => (u.goals || []).length > 0,
};
exports.claimMission = async (req, res) => {
    try {
        const id = String(req.body.id || "");
        if (!MISSIONS[id]) return fail(res, 400, "Unknown mission");
        const u = await User.findById(req.user.id);
        if (u.missionsDone.includes(id)) return fail(res, 400, "Already claimed");
        if (!(await MISSIONS[id](u))) return fail(res, 400, "Finish the mission first");
        const r = await User.updateOne({ _id: u._id, missionsDone: { $ne: id } }, {
            $push: { missionsDone: id, creditLog: { $each: [{ amount: MISSION_REWARD, reason: "mission", at: new Date() }], $slice: -500 } },
            $inc: { credits: MISSION_REWARD },
        });
        if (!r.modifiedCount) return fail(res, 400, "Already claimed");
        return ok(res, req.user.id, `Mission complete: +${MISSION_REWARD} credits`);
    } catch (e) {
        return fail(res, 500, "Could not claim the mission", e);
    }
};
