// One dividend / bonus / split applied to one user's holding. The unique index makes the job safe to re-run.
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    symbol: { type: String, required: true },
    exDate: { type: String, required: true },   // YYYY-MM-DD
    purpose: { type: String, required: true },
    kind: { type: String, enum: ["Dividend", "Bonus", "Split"] },
    shares: { type: Number },                   // shares held on the ex-date
    amount: { type: Number },                   // cash credited (dividend)
    newShares: { type: Number },                // shares added (bonus / split)
    at: { type: Date, default: Date.now },
});
schema.index({ user: 1, symbol: 1, exDate: 1, purpose: 1 }, { unique: true });

module.exports = mongoose.model("CorporateCredit", schema);
