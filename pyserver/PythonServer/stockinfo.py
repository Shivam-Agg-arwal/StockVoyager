"""Stock profile for the Stock page: quote + key stats, quarterly results, shareholding,
corporate actions, announcements, Wikipedia summary, news headlines, OHLC candles, and
rule-based strengths / watch-outs computed from that data (not investment advice)."""
import json
import math
import re
import statistics
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta

from flask import Blueprint, jsonify, request
from nsepython import nsefetch, nse_eq
from nselib import capital_market

from market import cached, _history, _index_history, _safe

bp = Blueprint("stockinfo", __name__, url_prefix="/market/stock")
NSE = "https://www.nseindia.com/api/"
UA = {"User-Agent": "StockVoyager/1.0 (learning app; local dev)"}


def _num(v):
    try:
        return float(str(v).replace(",", "").strip())
    except (TypeError, ValueError):
        return None


def _get(url, timeout=12):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


# ---------------- pieces ----------------
def _quote(sym):
    def load():
        q = nse_eq(sym)
        info, meta = q.get("info") or {}, q.get("metadata") or {}
        p, sec, tr = q.get("priceInfo") or {}, q.get("securityInfo") or {}, q.get("tradeInfo") or {}
        wk = p.get("weekHighLow") or {}
        day = p.get("intraDayHighLow") or {}
        return {
            "symbol": sym,
            "companyName": info.get("companyName") or meta.get("companyName"),
            "industry": info.get("industry") or sec.get("basicIndustry"),
            "sector": sec.get("sector"),
            "macro": sec.get("macro"),
            "index": sec.get("index"),
            "listingDate": (sec.get("listingDate") or "").split(" ")[0] or None,
            "isin": info.get("isin"),
            "lastPrice": p.get("lastPrice"), "change": p.get("change"), "pChange": p.get("pChange"),
            "open": p.get("open"), "prevClose": p.get("previousClose"), "vwap": p.get("vwap"),
            "dayHigh": day.get("max") or meta.get("dayHigh"), "dayLow": day.get("min") or meta.get("dayLow"),
            "weekHigh": wk.get("max"), "weekLow": wk.get("min"),
            "weekHighDate": wk.get("maxDate"), "weekLowDate": wk.get("minDate"),
            "volume": tr.get("totalTradedVolume"), "valueTraded": tr.get("totalTradedValue"),
            "deliveryPct": _num(tr.get("deliveryToTradedQuantity") or sec.get("deliveryTotradedQuantity")),
            "marketCap": tr.get("totalMarketCap"), "freeFloatCap": tr.get("ffmc"),
            "issuedSize": tr.get("issuedSize"), "faceValue": tr.get("faceValue"),
            "pe": _num(sec.get("pdSymbolPe")), "sectorPe": _num(sec.get("pdSectorPe")),
            "status": meta.get("symbolStatus"),
        }
    return cached(f"sq:{sym}", 45, load)


def _corp(sym):
    def load():
        d = nsefetch(f"{NSE}top-corp-info?symbol={urllib.parse.quote(sym)}&market=equities")
        pick = lambda k: (d.get(k) or {}).get("data") if isinstance(d.get(k), dict) else d.get(k)
        res = []
        for r in pick("financial_results") or []:
            res.append({"period": r.get("to_date"), "income": _num(r.get("income") or r.get("totalIncome")),
                        "profit": _num(r.get("proLossAftTax") or r.get("netProLossAftTax")), "eps": _num(r.get("reDilEPS") or r.get("eps")),
                        "consolidated": r.get("consolidated")})
        sh = []
        for date, rows in (pick("shareholdings_patterns") or {}).items():
            row = {k: _num(v) for r in rows for k, v in r.items()}
            sh.append({"date": date, "promoter": row.get("Promoter & Promoter Group"), "public": row.get("Public")})
        sh.sort(key=lambda r: datetime.strptime(r["date"], "%d-%b-%Y"))
        return {
            "results": res,
            "shareholding": sh,
            "actions": [{"date": a.get("exdate"), "purpose": a.get("purpose")} for a in (pick("corporate_actions") or [])][:8],
            "announcements": [{"date": a.get("broadcastdate"), "subject": a.get("subject")} for a in (pick("latest_announcements") or [])][:6],
            "meetings": [{"date": m.get("meetingdate"), "purpose": m.get("purpose")} for m in (pick("borad_meeting") or [])][:3],
        }
    return cached(f"corp:{sym}", 1800, load)


def _results_history(sym):
    def load():
        d = nsefetch(f"{NSE}NextApi/apiClient/GetQuoteApi?functionName=getFinancialResultData&symbol={urllib.parse.quote(sym)}&marketApiType=equities&noOfRecords=8")
        return [{"period": r.get("to_date"), "income": _num(r.get("totalIncome")), "profit": _num(r.get("netProLossAftTax")),
                 "eps": _num(r.get("eps")), "consolidated": r.get("consolidated")} for r in d or []]
    return cached(f"res:{sym}", 6 * 3600, load)


def _about(name):
    def load():
        title = re.sub(r"\b(Limited|Ltd\.?)\b", "", name or "", flags=re.I).strip()
        for t in (title, f"{title} (company)", name):
            try:
                d = json.loads(_get("https://en.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(t.replace(" ", "_"))))
                if d.get("type") == "standard" and d.get("extract"):
                    return {"text": d["extract"], "url": (d.get("content_urls") or {}).get("desktop", {}).get("page"),
                            "image": (d.get("thumbnail") or {}).get("source"), "source": "Wikipedia"}
            except Exception:
                continue
        return None
    return cached(f"about:{name}", 24 * 3600, load)


def _news(name, sym):
    def load():
        q = urllib.parse.quote(f"\"{re.sub(r' (Limited|Ltd)$', '', name or sym)}\" share OR stock")
        xml = _get(f"https://news.google.com/rss/search?q={q}&hl=en-IN&gl=IN&ceid=IN:en")
        root = ET.fromstring(xml)
        items = []
        for it in root.iter("item"):
            title = it.findtext("title") or ""
            src = it.find("source")
            source = src.text if src is not None else ""
            if source and title.endswith(" - " + source):
                title = title[: -len(source) - 3]
            items.append({"title": title, "link": it.findtext("link"), "source": source, "date": it.findtext("pubDate")})
            if len(items) >= 6:
                break
        return items
    return cached(f"news:{sym}", 1800, load)


def _candles(sym, days):
    """Daily OHLC from NSE bhavcopy history, scaled to NSE's split/bonus-adjusted closes."""
    def load():
        end = datetime.now()
        start = end - timedelta(days=days + 5)
        df = capital_market.price_volume_and_deliverable_position_data(sym, start.strftime("%d-%m-%Y"), end.strftime("%d-%m-%Y"))
        df = df[df["Series"] == "EQ"] if "Series" in df.columns else df
        adj = {datetime.utcfromtimestamp(t / 1000).strftime("%Y-%m-%d"): v for t, v in (_history(sym, "1Y" if days <= 366 else "5Y") or [])}
        out = []
        for r in df.to_dict("records"):
            dt = datetime.strptime(r["Date"], "%d-%b-%Y")
            o, h, l, c = (_num(r[k]) for k in ("OpenPrice", "HighPrice", "LowPrice", "ClosePrice"))
            if None in (o, h, l, c):
                continue
            k = adj.get(dt.strftime("%Y-%m-%d"))
            f = (k / c) if k and c else 1.0
            out.append([int(dt.timestamp() * 1000), round(o * f, 2), round(h * f, 2), round(l * f, 2), round(c * f, 2), r.get("TotalTradedQuantity")])
        out.sort(key=lambda x: x[0])
        return out
    return cached(f"ohlc:{sym}:{days}", 3600, load)


# ---------------- strengths / watch-outs ----------------
def _insights(q, corp, results, hist1y, nifty1y):
    good, watch = [], []
    price = q.get("lastPrice")

    hi, lo = q.get("weekHigh"), q.get("weekLow")
    if price and hi and lo and hi > lo:
        pos = (price - lo) / (hi - lo)
        if pos >= 0.9:
            good.append(("Near its 52-week high", f"At ₹{price:,.0f}, it's within {100 * (hi - price) / hi:.1f}% of the year's high of ₹{hi:,.0f}. Buyers have been in control."))
        elif pos <= 0.15:
            watch.append(("Near its 52-week low", f"At ₹{price:,.0f}, it's close to the year's low of ₹{lo:,.0f}. The market has been selling; find out why before buying."))

    pe, spe = q.get("pe"), q.get("sectorPe")
    if pe and spe and pe > 0:
        if pe < spe * 0.85:
            good.append(("Cheaper than its sector", f"P/E of {pe:.1f} vs {spe:.1f} for its sector. You pay less for each rupee of profit than for similar companies."))
        elif pe > spe * 1.25:
            watch.append(("Pricier than its sector", f"P/E of {pe:.1f} vs {spe:.1f} for its sector. The market expects faster growth; if it doesn't come, the price can fall."))
    elif pe is not None and pe <= 0:
        watch.append(("Loss-making", "A negative or zero P/E means the company didn't earn a profit over the last year."))

    if hist1y and nifty1y and len(hist1y) > 50 and len(nifty1y) > 50:
        r = hist1y[-1][1] / hist1y[0][1] - 1
        n = nifty1y[-1][1] / nifty1y[0][1] - 1
        if r > n + 0.05:
            good.append(("Beat the market this year", f"Up {100 * r:.1f}% over one year vs {100 * n:.1f}% for NIFTY 50."))
        elif r < n - 0.05:
            watch.append(("Lagged the market this year", f"{'Up' if r >= 0 else 'Down'} {abs(100 * r):.1f}% over one year vs {100 * n:+.1f}% for NIFTY 50."))
        closes = [p[1] for p in hist1y]
        rets = [math.log(b / a) for a, b in zip(closes, closes[1:]) if a and b]
        if len(rets) > 30:
            vol = statistics.pstdev(rets) * math.sqrt(250) * 100
            if vol >= 40:
                watch.append(("Very volatile", f"Price swings are large: about {vol:.0f}% a year. Expect big ups and downs."))
            elif vol <= 22:
                good.append(("Steady mover", f"Annual volatility around {vol:.0f}%, calmer than most stocks."))
        if len(closes) >= 200:
            ma200 = sum(closes[-200:]) / 200
            if price and price > ma200 * 1.03:
                good.append(("In an uptrend", f"Trading above its 200-day average of ₹{ma200:,.0f}, a common sign of a healthy long-term trend."))
            elif price and price < ma200 * 0.97:
                watch.append(("In a downtrend", f"Trading below its 200-day average of ₹{ma200:,.0f}."))

    # profit trend: compare latest quarter with the same quarter a year earlier, else the previous quarter
    rows = sorted([r for r in results if r.get("profit") is not None and r.get("period")],
                  key=lambda r: datetime.strptime(r["period"], "%d %b %Y"), reverse=True)
    if rows:  # only compare like with like (standalone vs consolidated)
        rows = [r for r in rows if r.get("consolidated") == rows[0].get("consolidated")]
    if len(rows) >= 2:
        latest = rows[0]
        ld = datetime.strptime(latest["period"], "%d %b %Y")
        yoy = next((r for r in rows if abs((ld - datetime.strptime(r["period"], "%d %b %Y")).days - 365) < 20), None)
        base, label = (yoy, "a year earlier") if yoy else (rows[1], "the quarter before")
        if base["profit"] and base["profit"] > 0:
            g = latest["profit"] / base["profit"] - 1
            if g >= 0.1:
                good.append(("Profits growing", f"Net profit for the quarter ending {latest['period']} was {100 * g:.0f}% higher than {label}."))
            elif g <= -0.1:
                watch.append(("Profits falling", f"Net profit for the quarter ending {latest['period']} was {abs(100 * g):.0f}% lower than {label}."))

    sh = [s for s in corp.get("shareholding", []) if s.get("promoter") is not None]
    if sh:
        last = sh[-1]["promoter"]
        if last >= 50:
            good.append(("Founders hold a big stake", f"Promoters own {last:.1f}% of the company, so their interests line up with shareholders'."))
        if len(sh) >= 3 and sh[0]["promoter"] - last >= 2:
            watch.append(("Promoters selling", f"Promoter holding fell from {sh[0]['promoter']:.1f}% to {last:.1f}% over recent quarters."))

    dp = q.get("deliveryPct")
    if dp and dp >= 55:
        good.append(("Investors holding, not flipping", f"{dp:.0f}% of today's traded shares were taken for delivery, a sign of long-term buyers."))
    elif dp and dp <= 25:
        watch.append(("Mostly short-term trading", f"Only {dp:.0f}% of today's traded shares were taken for delivery; most activity is intraday."))

    divs = [a for a in corp.get("actions", []) if "dividend" in (a.get("purpose") or "").lower()]
    if divs:
        try:
            recent = [a for a in divs if datetime.strptime(a["date"], "%d-%b-%Y") > datetime.now() - timedelta(days=400)]
        except (TypeError, ValueError):
            recent = []
        if recent:
            good.append(("Pays dividends", f"Latest: {recent[0]['purpose'].replace('Dividend - ', '')} (ex-date {recent[0]['date']})."))

    to = lambda xs: [{"title": t, "detail": d} for t, d in xs]
    return {"strengths": to(good)[:6], "watchouts": to(watch)[:6]}


# ---------------- routes ----------------
@bp.get("/<symbol>/profile")
def profile(symbol):
    sym = symbol.upper()
    q = _safe(_quote, sym, default=None)
    if not q or not q.get("lastPrice"):
        return jsonify({"error": f"No NSE data for {sym}"}), 404
    corp = _safe(_corp, sym, default={}) or {}
    results = corp.get("results") or []
    older = _safe(_results_history, sym, default=[]) or []
    seen = {r["period"] for r in results}
    results = results + [r for r in older if r["period"] not in seen]
    results.sort(key=lambda r: datetime.strptime(r["period"], "%d %b %Y") if r.get("period") else datetime.min)
    hist1y = _safe(_history, sym, "1Y", default=[]) or []
    nifty1y = _safe(_index_history, "NIFTY 50", "1Y", default=[]) or []
    return jsonify({
        "quote": q,
        "results": results[-6:],
        "shareholding": corp.get("shareholding", [])[-6:],
        "actions": corp.get("actions", []),
        "announcements": corp.get("announcements", []),
        "meetings": corp.get("meetings", []),
        "about": _safe(_about, q.get("companyName") or sym, default=None),
        "news": _safe(_news, q.get("companyName") or sym, sym, default=[]),
        "insights": _insights(q, corp, results, hist1y, nifty1y),
        "returns": {
            "1Y": round(100 * (hist1y[-1][1] / hist1y[0][1] - 1), 2) if len(hist1y) > 2 else None,
            "nifty1Y": round(100 * (nifty1y[-1][1] / nifty1y[0][1] - 1), 2) if len(nifty1y) > 2 else None,
        },
        "asOf": datetime.now().isoformat(timespec="minutes"),
    })


@bp.get("/<symbol>/candles")
def candles(symbol):
    days = {"1M": 31, "3M": 92, "6M": 183, "1Y": 366}.get(request.args.get("period", "3M"), 92)
    return jsonify(_safe(_candles, symbol.upper(), days, default=[]))


@bp.get("/actions")
def actions():
    """Corporate actions (dividends, splits, bonus) for several symbols: ?symbols=ITC,TCS"""
    syms = [s.strip().upper() for s in request.args.get("symbols", "").split(",") if s.strip()][:60]
    out = {}
    for s in syms:
        corp = _safe(_corp, s, default={}) or {}
        out[s] = corp.get("actions", [])
    return jsonify(out)
