require("dotenv").config();
const app = require("./app");
const { dbConnect } = require("./config/database");
const Order = require("./models/Order");
const { fillPending } = require("./services/orders");
const { runCorporateActions } = require("./services/corporate");
const { processIpos } = require("./services/ipo");

const PORT = process.env.PORT || 5000;
dbConnect();

// Background jobs (in-process; one server instance).
const log = (name) => (r) => { if (r && (r.filled || r.failed || r.applied || r.allotted || r.listed)) console.log(name, r); };
const safe = (name, fn) => () => fn().then(log(name)).catch((e) => console.error(name, "failed:", e.message));
setTimeout(async () => {
    // an order interrupted mid-fill by a restart is marked failed rather than risk filling twice
    await Order.updateMany({ status: "filling" }, { status: "failed", reason: "Interrupted by a server restart. Place it again.", doneAt: new Date() }).catch(() => {});
    safe("orders", fillPending)();
    safe("corporate", runCorporateActions)();
    safe("ipo", processIpos)();
}, 5000);
setInterval(safe("orders", fillPending), 60 * 1000);
setInterval(safe("ipo", processIpos), 30 * 60 * 1000);
setInterval(safe("corporate", runCorporateActions), 6 * 3600 * 1000);

app.listen(PORT, () => {
    console.log(`Your backend is running on ${PORT}`);
});
