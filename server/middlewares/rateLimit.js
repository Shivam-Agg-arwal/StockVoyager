// Small in-memory rate limiter (one server instance). Counts requests per IP + email in a time window.
const hits = new Map();
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, 60000).unref();

exports.rateLimit = ({ windowMs = 15 * 60000, max = 10, message = "Too many tries. Wait a few minutes and try again." } = {}) => (req, res, next) => {
    const email = String((req.body && (req.body.email || req.body.emailID)) || "").toLowerCase().slice(0, 100);
    const key = `${req.baseUrl}${req.path}|${req.ip}|${email}`;
    const now = Date.now();
    const h = hits.get(key);
    if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return next(); }
    h.n += 1;
    if (h.n > max) {
        res.set("Retry-After", String(Math.ceil((h.reset - now) / 1000)));
        return res.status(429).json({ success: false, message: "rate limited", toastMessage: message });
    }
    return next();
};
