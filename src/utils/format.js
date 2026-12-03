// Indian-style number formatting used across the redesigned screens.

const inrFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const inrFmt0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export const isNum = (n) => typeof n === "number" && Number.isFinite(n);

/** ₹12,34,567.89 (or ₹12,34,568 with { decimals: 0 }) */
export function inr(n, { decimals = 2, sign = false } = {}) {
    if (!isNum(n)) return "—";
    if (Math.abs(n) < 0.5 * Math.pow(10, -decimals)) n = 0;
    const s = (decimals === 0 ? inrFmt0 : inrFmt).format(Math.abs(n));
    const pre = n < 0 ? "−" : sign && n > 0 ? "+" : "";
    return `${pre}₹${s}`;
}

/** ₹12.4L / ₹3.2Cr for tight spaces */
export function inrShort(n) {
    if (!isNum(n)) return "—";
    const a = Math.abs(n);
    const pre = n < 0 ? "−" : "";
    if (a >= 1e7) return `${pre}₹${(a / 1e7).toFixed(2)}Cr`;
    if (a >= 1e5) return `${pre}₹${(a / 1e5).toFixed(2)}L`;
    return `${pre}₹${inrFmt0.format(a)}`;
}

export function pct(n, { sign = true, decimals = 2 } = {}) {
    if (!isNum(n)) return "—";
    if (Math.abs(n) < 0.5 * Math.pow(10, -decimals)) n = 0;
    const pre = n < 0 ? "−" : sign && n > 0 ? "+" : "";
    return `${pre}${Math.abs(n).toFixed(decimals)}%`;
}

export function num(n, decimals = 2) {
    if (!isNum(n)) return "—";
    return new Intl.NumberFormat("en-IN", { maximumFractionDigits: decimals, minimumFractionDigits: decimals }).format(n);
}

export const tone = (n) => (!isNum(n) || Math.abs(n) < 0.005 ? "text-muted" : n > 0 ? "text-up" : "text-down");

export function initials(text = "") {
    const words = String(text).replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/);
    if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
    return String(text).slice(0, 2).toUpperCase();
}

export function shortDate(d) {
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
