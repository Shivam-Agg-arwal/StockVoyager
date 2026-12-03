// Capital gains on listed Indian equity (FY 2026-27 rules), worked out from the user's own trades.
// STCG (held ≤ 12 months): 20%. LTCG (held > 12 months): 12.5% on gains above ₹1.25 lakh a year. 4% cess on the tax.
// Lots are matched first-in, first-out, like the income-tax rules require. This is an estimate for learning.
const RULES = { stcgRate: 0.2, ltcgRate: 0.125, ltcgExempt: 125000, cess: 0.04, longAfterDays: 365 };

// Taxed differently from listed shares (slab rate / 24-month rule), so reported but not taxed here
const NON_EQUITY = new Set(["GOLDBEES", "SILVERBEES", "LIQUIDBEES", "MON100", "MAFANG"]);
const categoryOf = (sym) => (/\.US$/.test(sym) ? "us" : NON_EQUITY.has(sym) ? "other" : "equity");

const r2 = (n) => Math.round(n * 100) / 100;
const DAY = 86400000;
const sttOf = (t) => ((t.chargeItems || []).find((c) => c.label === "STT") || {}).amount || 0;

// Indian financial year (1 Apr – 31 Mar) containing a date, in IST
function fyOf(d) {
    const t = new Date(new Date(d).getTime() + 330 * 60000);
    const y = t.getUTCMonth() >= 3 ? t.getUTCFullYear() : t.getUTCFullYear() - 1;
    return { label: `FY ${y}-${String((y + 1) % 100).padStart(2, "0")}`, start: new Date(Date.UTC(y, 3, 1) - 330 * 60000), end: new Date(Date.UTC(y + 1, 3, 1) - 330 * 60000) };
}

/** Walk all trades in date order; return realised gains (per matched lot) and the lots still held. */
function matchLots(transactions) {
    const lots = {};      // symbol -> [{ qty, costPerShare, date }]
    const realised = [];
    const txns = [...transactions].sort((a, b) => new Date(a.orderDate) - new Date(b.orderDate));
    for (const t of txns) {
        const sym = t.stockSymbol;
        const q = Number(t.quantity) || 0;
        const list = (lots[sym] = lots[sym] || []);
        if (t.orderType === "Buy" && q > 0) {
            // cost includes brokerage and fees, but STT can't be added to cost
            const cost = t.tradeValue + (t.charges || 0) - sttOf(t);
            list.push({ qty: q, costPerShare: cost / q, date: new Date(t.orderDate) });
        } else if ((t.orderType === "IPO" || t.orderType === "Bonus") && q > 0) {
            list.push({ qty: q, costPerShare: t.orderType === "IPO" ? t.price : 0, date: new Date(t.orderDate) });
        } else if (t.orderType === "Split" && q > 0) {
            // a split adds shares to every lot; dates and total cost stay the same
            const held = list.reduce((a, l) => a + l.qty, 0);
            if (held > 0) {
                const f = (held + q) / held;
                list.forEach((l) => { l.qty *= f; l.costPerShare /= f; });
            }
        } else if (t.orderType === "Sell" && q > 0) {
            const netPerShare = (t.tradeValue - (t.charges || 0) + sttOf(t)) / q;
            let left = q;
            while (left > 1e-9 && list.length) {
                const lot = list[0];
                const take = Math.min(lot.qty, left);
                const held = (new Date(t.orderDate) - lot.date) / DAY;
                realised.push({
                    symbol: sym, category: categoryOf(sym), qty: take,
                    buyDate: lot.date, sellDate: new Date(t.orderDate), daysHeld: Math.floor(held),
                    term: held > RULES.longAfterDays ? "long" : "short",
                    cost: r2(take * lot.costPerShare), proceeds: r2(take * netPerShare),
                    gain: r2(take * (netPerShare - lot.costPerShare)),
                });
                lot.qty -= take;
                left -= take;
                if (lot.qty <= 1e-9) list.shift();
            }
        }
    }
    return { realised, lots };
}

/** Set-off and tax for one financial year of realised equity gains. */
function yearSummary(realised, fy) {
    const inYear = realised.filter((e) => e.sellDate >= fy.start && e.sellDate < fy.end);
    const eq = inYear.filter((e) => e.category === "equity");
    const sum = (arr) => r2(arr.reduce((a, e) => a + e.gain, 0));
    const stcg = sum(eq.filter((e) => e.term === "short"));
    const ltcg = sum(eq.filter((e) => e.term === "long"));
    // a short-term loss can cut long-term gains too; a long-term loss can only cut long-term gains
    let st = stcg, lt = ltcg;
    if (st < 0) { lt += st; st = 0; }
    const carryForward = r2(Math.max(0, -lt));
    lt = Math.max(0, lt);
    const exemptUsed = Math.min(lt, RULES.ltcgExempt);
    const taxableLtcg = r2(lt - exemptUsed);
    const stcgTax = r2(st * RULES.stcgRate);
    const ltcgTax = r2(taxableLtcg * RULES.ltcgRate);
    const cess = r2((stcgTax + ltcgTax) * RULES.cess);
    return {
        fy: fy.label, stcg, ltcg, exemptUsed: r2(exemptUsed), exemptLeft: r2(RULES.ltcgExempt - exemptUsed), taxableStcg: r2(st), taxableLtcg,
        stcgTax, ltcgTax, cess, totalTax: r2(stcgTax + ltcgTax + cess), carryForwardLoss: carryForward,
        otherGains: sum(inYear.filter((e) => e.category !== "equity")),
        trades: inYear.length,
    };
}

function taxReport(transactions, now = new Date()) {
    const { realised, lots } = matchLots(transactions);
    const fy = fyOf(now);
    const open = Object.entries(lots).filter(([, l]) => l.length).map(([symbol, l]) => ({
        symbol, category: categoryOf(symbol),
        lots: l.map((x) => ({ qty: r2(x.qty), costPerShare: r2(x.costPerShare), date: x.date, longOn: new Date(x.date.getTime() + (RULES.longAfterDays + 1) * DAY) })),
    }));
    return {
        rules: RULES,
        year: yearSummary(realised, fy),
        realised: realised.filter((e) => e.sellDate >= fy.start).sort((a, b) => b.sellDate - a.sellDate).slice(0, 100),
        open,
    };
}

module.exports = { taxReport, matchLots, yearSummary, fyOf, RULES, categoryOf };
