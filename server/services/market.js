// Market clock and live prices for the server. NSE hours: Mon–Fri 9:15–15:30 IST, minus trading holidays.
const PY_URL = process.env.PY_URL || "http://localhost:5001";
const OPEN = 9 * 60 + 15, CLOSE = 15 * 60 + 30;

let holidayCache = { at: 0, dates: new Set() };
async function holidays() {
    if (Date.now() - holidayCache.at < 6 * 3600e3 && holidayCache.at) return holidayCache.dates;
    try {
        const d = await (await fetch(`${PY_URL}/market/holidays`)).json();
        holidayCache = { at: Date.now(), dates: new Set((d.holidays || []).map((h) => h.date)) };
    } catch (e) { /* keep the old list */ }
    return holidayCache.dates;
}

// IST wall-clock parts for a Date
function ist(now = new Date()) {
    const t = new Date(now.getTime() + 330 * 60000);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), dow: t.getUTCDay(), mins: t.getUTCHours() * 60 + t.getUTCMinutes() };
}
const ymd = (p) => `${p.y}-${String(p.m + 1).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
// Date for an IST calendar day at hh:mm IST
const istDate = (y, m, d, mins) => new Date(Date.UTC(y, m, d, 0, mins) - 330 * 60000);

function clockFor(now, hol) {
    // MARKET_FORCE=open|closed is for local testing only
    const force = process.env.MARKET_FORCE;
    const p = ist(now);
    const trading = (q) => q.dow !== 0 && q.dow !== 6 && !hol.has(ymd(q));
    const open = force ? force === "open" : trading(p) && p.mins >= OPEN && p.mins < CLOSE;
    if (open) return { open: true, closesAt: istDate(p.y, p.m, p.d, CLOSE) };
    let day = istDate(p.y, p.m, p.d, OPEN);
    if (!(trading(p) && p.mins < OPEN)) day = new Date(day.getTime() + 86400000);
    for (let i = 0; i < 15 && !trading(ist(day)); i++) day = new Date(day.getTime() + 86400000);
    return { open: false, nextOpen: day };
}

// US stocks (symbols ending in .US): NYSE/Nasdaq hours, 9:30–16:00 New York time, Mon–Fri.
// US exchange holidays are not modelled; on those days an order simply waits for a price.
const isUS = (symbol) => /\.US$/.test(String(symbol || ""));
function nyParts(now) {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", weekday: "short", hourCycle: "h23" });
    const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
    return { dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), mins: Number(p.hour) * 60 + Number(p.minute) };
}
function usClock(now = new Date()) {
    const force = process.env.MARKET_FORCE;
    const US_OPEN = 9 * 60 + 30, US_CLOSE = 16 * 60;
    const p = nyParts(now);
    const weekday = p.dow >= 1 && p.dow <= 5;
    const open = force ? force === "open" : weekday && p.mins >= US_OPEN && p.mins < US_CLOSE;
    if (open) return { open: true, closesAt: new Date(now.getTime() + (US_CLOSE - p.mins) * 60000), exchange: "US" };
    // walk forward minute-accurately to the next 9:30 New York on a weekday
    let t = new Date(now.getTime() - (now.getTime() % 60000));
    let mins = weekday && p.mins < US_OPEN ? US_OPEN - p.mins : 24 * 60 - p.mins + US_OPEN;
    t = new Date(t.getTime() + mins * 60000);
    for (let i = 0; i < 7 && !(nyParts(t).dow >= 1 && nyParts(t).dow <= 5); i++) t = new Date(t.getTime() + 86400000);
    // daylight-saving changes can shift by an hour; snap to 9:30 New York
    const q = nyParts(t);
    t = new Date(t.getTime() + (US_OPEN - q.mins) * 60000);
    return { open: false, nextOpen: t, exchange: "US" };
}

async function marketClock(now = new Date(), symbol) {
    if (isUS(symbol)) return usClock(now);
    return { ...clockFor(now, await holidays()), exchange: "NSE" };
}

async function livePrices(symbols) {
    const r = await fetch(`${PY_URL}/market/quotes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbols }),
    });
    const q = await r.json();
    const out = {};
    for (const s of symbols) if (q[s] && Number(q[s].lastPrice) > 0) out[s] = Number(q[s].lastPrice);
    return out;
}

async function livePrice(symbol) {
    try { return (await livePrices([symbol]))[symbol] || null; } catch (e) { return null; }
}

const whenText = (d) =>
    d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

module.exports = { marketClock, clockFor, usClock, isUS, livePrice, livePrices, whenText, ist, ymd, PY_URL };
