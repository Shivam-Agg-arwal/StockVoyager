// The Express app without starting it, so tests can load it.
const express = require("express");
const app = express();

const userRoutes = require("./routes/User");
const profileRoutes = require("./routes/Profile");
const watchlistRoutes = require("./routes/Watchlist");
const stockRoutes = require("./routes/Stock");
const graphRoutes = require("./routes/Graph");
const transactionRoutes = require("./routes/Transaction");
const newsRoutes = require("./routes/News");
const priceStockRoutes = require("./routes/PriceStock");
const meRoutes = require("./routes/Me");
const ipoRoutes = require("./routes/Ipo");
const aiRoutes = require("./routes/Ai");

const cookieParser = require("cookie-parser");
const fileUpload = require("express-fileupload");
const { cloudinaryConnect } = require("./config/cloudinary");
const cors = require("cors");
require("dotenv").config();

// behind a host like Render/Railway, trust its proxy so rate limits see the real visitor IP
if (process.env.TRUST_PROXY) app.set("trust proxy", 1);
app.use(cookieParser());
app.use(express.json({ limit: "400kb" }));

// Sites allowed to call this API: localhost plus FRONTEND_URL / ALLOWED_ORIGINS (comma-separated) from the host's settings
const allowedOrigins = [
    "http://localhost:3000",
    "https://stock-voyager.vercel.app",
    ...[process.env.FRONTEND_URL, ...(process.env.ALLOWED_ORIGINS || "").split(",")].map((s) => (s || "").trim().replace(/\/$/, "")).filter(Boolean),
];

app.use(
    cors({
        origin: function (origin, callback) {
            if (!origin) return callback(null, true); // Allow requests with no origin (like mobile apps or curl requests)
            if (allowedOrigins.indexOf(origin) === -1) {
                const msg =
                    "The CORS policy for this site does not allow access from the specified Origin.";
                return callback(new Error(msg), false);
            }
            return callback(null, true);
        },
        credentials: true,
    })
);

app.use(
    fileUpload({
        useTempFiles: true,
        tempFileDir: "/tmp",
    })
);

cloudinaryConnect();

app.use("/api/v1/auth", userRoutes);
app.use("/api/v1/profile", profileRoutes);
app.use("/api/v1/watchlist", watchlistRoutes);
app.use("/api/v1/stock", stockRoutes);
app.use("/api/v1/graph", graphRoutes);
app.use("/api/v1/transaction", transactionRoutes);
app.use("/api/v1/news", newsRoutes);
app.use("/api/v1/stockPrice", priceStockRoutes);
app.use("/api/v1/me", meRoutes);
app.use("/api/v1/ipo", ipoRoutes);
app.use("/api/v1/ai", aiRoutes);

app.get("/", (req, res) => {
    return res.json({
        success: true,
        message: "Default route has been running successfully",
    });
});

module.exports = app;
