// Shared AI answers (e.g. a stock's "In plain words" card), one per key per day.
const mongoose = require("mongoose");
const schema = new mongoose.Schema({
    key: { type: String, required: true, unique: true },
    data: { type: mongoose.Schema.Types.Mixed },
    createdAt: { type: Date, default: Date.now, expires: 3 * 86400 },
});
module.exports = mongoose.model("AiCache", schema);
