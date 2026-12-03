// A4: "Try the demo account". Each click creates a throwaway account with a small starter
// portfolio at live prices, so visitors can explore without signing up. Demo accounts
// older than two days are cleaned up whenever a new one is made.
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Profile = require("../models/Profile");
const Stock = require("../models/Stock");
const Transaction = require("../models/Transaction");
const PortfolioGraphReading = require("../models/PortfolioGraphReading");

const PY_URL = process.env.PY_URL || "http://localhost:5001";
const DEMO_DOMAIN = "@demo.stockvoyager.local";
const STARTER = [["RELIANCE", 6], ["TCS", 4], ["HDFCBANK", 10], ["INFY", 8], ["ITC", 25]];
const WATCH = ["SBIN", "BHARTIARTL", "TITAN"];

async function cleanup() {
    const old = await User.find({ emailID: { $regex: `${DEMO_DOMAIN.replace(/\./g, "\\.")}$` }, createdAt: { $lt: new Date(Date.now() - 2 * 86400000) } });
    for (const u of old) {
        await Promise.all([
            Stock.deleteMany({ _id: { $in: u.portfolio } }),
            Transaction.deleteMany({ _id: { $in: u.transactions } }),
            PortfolioGraphReading.deleteMany({ _id: { $in: u.portfolioGraph } }),
            Profile.deleteOne({ _id: u.additionalDetails }),
        ]);
        await User.deleteOne({ _id: u._id });
    }
}

exports.startDemo = async (req, res) => {
    try {
        cleanup().catch((e) => console.log("demo cleanup failed", e.message));

        let prices = {};
        try {
            const r = await fetch(`${PY_URL}/market/quotes`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ symbols: STARTER.map(([s]) => s) }),
            });
            const q = await r.json();
            for (const [s] of STARTER) if (q[s] && q[s].lastPrice) prices[s] = q[s].lastPrice;
        } catch (e) {
            console.log("demo: market data unavailable, starting with cash only");
        }

        const tag = crypto.randomBytes(4).toString("hex");
        const profile = await Profile.create({ gender: null, dateOfBirth: null, phoneNumber: null, about: null });
        const user = await User.create({
            firstName: "Demo",
            lastName: "Investor",
            emailID: `demo-${tag}${DEMO_DOMAIN}`,
            password: await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10),
            additionalDetails: profile._id,
            image: "https://api.dicebear.com/8.x/initials/svg?seed=Demo Investor",
            watchList: WATCH,
            credits: 25,
        });

        let spent = 0;
        for (const [symbol, qty] of STARTER) {
            const price = prices[symbol];
            if (!price) continue;
            const value = price * qty;
            const stock = await Stock.create({ stockSymbol: symbol, quantity: qty, buy_cost: value, current_price: price });
            const txn = await Transaction.create({ user: user._id, stockSymbol: symbol, quantity: qty, price, tradeValue: value, orderType: "Buy" });
            user.portfolio.push(stock._id);
            user.transactions.push(txn._id);
            spent += value;
        }
        user.walletBalance -= spent;
        user.boughtAmt = spent;
        user.portfolioBalance = spent;
        await user.save();

        const token = jwt.sign({ id: user._id, email: user.emailID }, process.env.JWT_SECRET, { expiresIn: "24h" });
        const data = await User.findById(user._id).select("-password")
            .populate("additionalDetails").populate("portfolio").populate("transactions").populate("portfolioGraph");
        return res.status(200).json({ success: true, token, user: data, toastMessage: "Welcome! This is a demo account with sample holdings." });
    } catch (error) {
        console.log("demo account failed", error);
        return res.status(500).json({ success: false, toastMessage: "Couldn't start the demo. Try again in a moment." });
    }
};

// A5: Continue with Google. Verifies a Google ID token, then logs in or creates the account.
// Needs GOOGLE_CLIENT_ID in server/.env (and VITE_GOOGLE_CLIENT_ID for the frontend).
exports.googleLogin = async (req, res) => {
    try {
        const clientId = process.env.GOOGLE_CLIENT_ID;
        if (!clientId) return res.status(400).json({ success: false, toastMessage: "Google sign-in isn't set up on this server yet." });
        const { credential } = req.body;
        if (!credential) return res.status(400).json({ success: false, toastMessage: "Google didn't send a sign-in token. Try again." });
        const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
        const info = await r.json();
        if (!r.ok || info.aud !== clientId || info.email_verified !== "true") {
            return res.status(401).json({ success: false, toastMessage: "Google sign-in couldn't be verified. Try again." });
        }
        let user = await User.findOne({ emailID: info.email });
        if (!user) {
            const profile = await Profile.create({ gender: null, dateOfBirth: null, phoneNumber: null, about: null });
            user = await User.create({
                firstName: info.given_name || info.email.split("@")[0],
                lastName: info.family_name || " ",
                emailID: info.email,
                password: await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10),
                additionalDetails: profile._id,
                image: info.picture || `https://api.dicebear.com/8.x/initials/svg?seed=${info.given_name || "U"}`,
            });
        }
        const token = jwt.sign({ id: user._id, email: user.emailID }, process.env.JWT_SECRET, { expiresIn: "24h" });
        const data = await User.findById(user._id).select("-password")
            .populate("additionalDetails").populate("portfolio").populate("transactions").populate("portfolioGraph");
        return res.status(200).json({ success: true, token, user: data, toastMessage: `Welcome, ${data.firstName}` });
    } catch (error) {
        console.log("google login failed", error);
        return res.status(500).json({ success: false, toastMessage: "Google sign-in failed. Try again." });
    }
};
