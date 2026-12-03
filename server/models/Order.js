// An order placed while the market was closed; it fills at the next open.
const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    stockSymbol: { type: String, required: true },
    side: { type: String, enum: ["Buy", "Sell"], required: true },
    quantity: { type: Number, required: true },
    estPrice: { type: Number },          // last price when placed
    estTotal: { type: Number },          // est. cost incl. charges (buy) — counts as blocked cash
    status: { type: String, enum: ["pending", "filling", "filled", "cancelled", "failed"], default: "pending", index: true },
    reason: { type: String },            // why it failed
    fillPrice: { type: Number },
    transaction: { type: mongoose.Schema.Types.ObjectId, ref: "Transaction" },
    createdAt: { type: Date, default: Date.now },
    doneAt: { type: Date },
});

module.exports = mongoose.model("Order", orderSchema);
