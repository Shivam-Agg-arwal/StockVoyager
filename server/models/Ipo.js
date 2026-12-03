const mongoose = require("mongoose");

// Latest NSE details for an IPO; subscription is refreshed while the issue is open.
const issueSchema = new mongoose.Schema({
    symbol: { type: String, required: true, unique: true },
    company: String,
    low: Number,
    high: Number,
    start: String,          // YYYY-MM-DD
    end: String,
    listingDate: String,
    issuePrice: Number,     // final price once known
    subscription: Number,   // times subscribed (overall)
    updatedAt: { type: Date, default: Date.now },
});

// A user's virtual application.
const appSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    symbol: { type: String, required: true },
    company: String,
    price: Number,          // applied at the top of the band (cut-off)
    lotSize: Number,
    lots: Number,
    amount: Number,         // money blocked
    status: { type: String, enum: ["applied", "allotted", "not_allotted", "listed", "withdrawn"], default: "applied" },
    allottedShares: { type: Number, default: 0 },
    subscriptionAtClose: Number,
    chance: Number,         // probability used for the lottery
    appliedAt: { type: Date, default: Date.now },
    decidedAt: Date,
    listedAt: Date,
});
appSchema.index({ user: 1, symbol: 1 }, { unique: true });

module.exports = {
    IpoIssue: mongoose.model("IpoIssue", issueSchema),
    IpoApplication: mongoose.model("IpoApplication", appSchema),
};
