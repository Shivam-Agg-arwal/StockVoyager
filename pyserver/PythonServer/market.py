"""Market data endpoints for the refreshed UI.

NSE retired /api/equity-stockIndices and /api/quote-equity in 2026, so this
module builds everything from the endpoints that still work:
  - live-analysis-variations (gainers / losers)  -> NIFTY 50 and wider-market quotes
  - live-analysis-most-active-securities         -> most traded
  - allIndices, marketStatus, holiday-master      -> ticker, open/closed, holidays
  - NextApi getSymbolChartData / getIndexChart    -> price history for sparklines and charts
Every call is cached in memory so the UI can poll without hammering NSE.
"""
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from flask import Blueprint, jsonify, request
from nsepython import nsefetch, nse_eq

bp = Blueprint("market", __name__, url_prefix="/market")

NSE = "https://www.nseindia.com/api/"
NEXT = NSE + "NextApi/apiClient/"
IST = timezone(timedelta(hours=5, minutes=30))

_cache = {}
_lock = threading.Lock()
_pool = ThreadPoolExecutor(max_workers=10)


def cached(key, ttl, fn):
    now = time.time()
    with _lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < ttl:
            return hit[1]
    value = fn()
    with _lock:
        _cache[key] = (now, value)
    return value


def _num(v):
    try:
        if isinstance(v, str):
            v = v.replace(",", "").replace("Cr", "").replace("L", "").strip()
        return float(v)
    except (TypeError, ValueError):
        return None


def _row(r):
    ltp = _num(r.get("ltp"))
    prev = _num(r.get("prev_price"))
    change = _num(r.get("net_price"))
    if change is not None and prev:
        # NSE's net_price is the % change in this feed; derive the rupee change
        pchange = change
        change = round(ltp - prev, 2) if ltp is not None else None
    else:
        pchange = _num(r.get("perChange"))
    return {
        "symbol": r.get("symbol"),
        "lastPrice": ltp,
        "change": change,
        "pChange": pchange,
        "open": _num(r.get("open_price")),
        "high": _num(r.get("high_price")),
        "low": _num(r.get("low_price")),
        "prevClose": prev,
        "volume": r.get("trade_quantity"),
        "turnoverCr": _num(r.get("turnover")),
    }


def _variations():
    def load():
        g = nsefetch(NSE + "live-analysis-variations?index=gainers")
        l = nsefetch(NSE + "live-analysis-variations?index=loosers")
        return g, l
    return cached("variations", 60, load)


def _quote_map():
    """symbol -> quote for every stock NSE lists in the gainers/losers feeds."""
    def build():
        g, l = _variations()
        out = {}
        for feed in (g, l):
            for key in ("allSec", "SecGtr20", "SecLwr20", "FOSec", "NIFTYNEXT50", "BANKNIFTY", "NIFTY"):
                for r in (feed.get(key) or {}).get("data", []):
                    out[r["symbol"]] = _row(r)
        return out
    return cached("quote_map", 60, build)


# NSE's gainers/losers feeds cap each list at ~20 rows, so stocks that moved
# least can be missing. These are filled in from per-symbol quotes.
NIFTY_EXTRA = ["RELIANCE", "HDFCBANK", "INFY", "ITC", "BAJFINANCE", "HCLTECH", "WIPRO",
               "ADANIENT", "EICHERMOT", "HDFCLIFE", "SBILIFE", "TITAN", "ONGC", "INDIGO",
               "JIOFIN", "BHARTIARTL"]


def _nifty50_members():
    """Official NIFTY 50 constituents (NSE archive CSV, refreshed twice a day)."""
    def load():
        import csv, io, urllib.request
        req = urllib.request.Request("https://nsearchives.nseindia.com/content/indices/ind_nifty50list.csv", headers={"User-Agent": "Mozilla/5.0"})
        text = urllib.request.urlopen(req, timeout=15).read().decode("utf-8-sig")
        return [r["Symbol"].strip() for r in csv.DictReader(io.StringIO(text)) if r.get("Symbol")]
    return cached("nifty50:members", 12 * 3600, load)


def _nifty50():
    # Preferred: all 50 members with official Upstox prices
    from upstox import enabled as upstox_on, quotes as upstox_quotes
    if upstox_on():
        members = _safe(_nifty50_members, default=[]) or []
        if len(members) >= 45:
            def build_up():
                q = upstox_quotes(members)
                return [q[s] for s in members if s in q]
            rows = _safe(cached, "nifty50:upstox", 30, build_up, default=[]) or []
            if len(rows) >= 45:
                return rows

    def build():
        g, l = _variations()
        rows = [_row(r) for r in (g.get("NIFTY") or {}).get("data", [])]
        rows += [_row(r) for r in (l.get("NIFTY") or {}).get("data", [])]
        seen, out = set(), []
        for r in rows:
            if r["symbol"] not in seen:
                seen.add(r["symbol"])
                out.append(r)
        qmap = _safe(_quote_map, default={}) or {}
        missing = [s for s in NIFTY_EXTRA if s not in seen]
        from upstox import quotes as upstox_quotes
        up = _safe(upstox_quotes, missing, default={}) or {}
        fills = [qmap.get(s) or up.get(s) for s in missing]
        need = [s for s, q in zip(missing, fills) if not q]
        fetched = dict(zip(need, _pool.map(lambda s: _safe(_single_quote, s), need)))
        for s, q in zip(missing, fills):
            q = q or fetched.get(s)
            if q and q.get("lastPrice") is not None and len(out) < 50:
                out.append(q)
        # NSE tells us which 50 stocks; Upstox gives the official live price for each
        from upstox import quotes as upstox_quotes
        live = _safe(upstox_quotes, [r["symbol"] for r in out], default={}) or {}
        for r in out:
            u = live.get(r["symbol"])
            if u:
                r.update({k: u[k] for k in ("lastPrice", "change", "pChange", "prevClose") if u.get(k) is not None})
        return out
    return cached("nifty50", 60, build)


def _most_active():
    def load():
        d = nsefetch(NSE + "live-analysis-most-active-securities?index=value")
        return [{
            "symbol": r.get("symbol"),
            "lastPrice": _num(r.get("lastPrice")),
            "pChange": _num(r.get("pChange")),
            "turnoverCr": _num(r.get("totalTradedValue")),
        } for r in d.get("data", [])]
    return cached("most_active", 60, load)


TICKER = ["NIFTY 50", "NIFTY BANK", "NIFTY NEXT 50", "NIFTY IT", "INDIA VIX"]


def _indices():
    def load():
        d = nsefetch(NSE + "allIndices")
        by = {r["index"]: r for r in d.get("data", [])}
        return [{
            "index": name,
            "last": by[name].get("last"),
            "change": by[name].get("variation"),
            "pChange": by[name].get("percentChange"),
        } for name in TICKER if name in by]
    return cached("indices", 60, load)


def _holidays():
    def load():
        d = nsefetch(NSE + "holiday-master?type=trading")
        days = []
        for r in d.get("CM", []):
            try:
                days.append({
                    "date": datetime.strptime(r["tradingDate"], "%d-%b-%Y").strftime("%Y-%m-%d"),
                    "name": r.get("description"),
                })
            except (KeyError, ValueError):
                pass
        return days
    return cached("holidays", 6 * 3600, load)


def _status():
    def load():
        d = nsefetch(NSE + "marketStatus")
        cm = next((m for m in d.get("marketState", []) if m.get("market") == "Capital Market"), {})
        return {
            "status": cm.get("marketStatus"),
            "message": cm.get("marketStatusMessage"),
            "tradeDate": cm.get("tradeDate"),
        }
    return cached("status", 60, load)


# NSE serves only 1D/1W/1M/1Y/5Y for stocks; other periods are trimmed from a longer one.
_SOURCE = {"3M": ("1Y", 92), "6M": ("1Y", 183), "3Y": ("5Y", 3 * 365)}


def _history(symbol, days):
    if days in _SOURCE:
        src, keep_days = _SOURCE[days]
        pts = _history(symbol, src)
        if not pts:
            return pts
        cutoff = pts[-1][0] - keep_days * 86400000
        return [p for p in pts if p[0] >= cutoff]

    def load():
        sym = symbol.upper()
        d = nsefetch(f"{NEXT}GetQuoteApi?functionName=getSymbolChartData&symbol={sym}EQN&days={days}")
        pts = [[p[0], p[1]] for p in d.get("grapthData", []) if p and p[1] is not None]
        pts.sort(key=lambda p: p[0])
        return pts
    return cached(f"hist:{symbol}:{days}", 3600, load)


def _index_history(index, flag):
    def load():
        d = nsefetch(f"{NEXT}indexTrackerApi?functionName=getIndexChart&&index={index.replace(' ', '%20')}&flag={flag}")
        pts = [[p[0], p[1]] for p in (d.get("data") or {}).get("grapthData", []) if p and p[1] is not None]
        pts.sort(key=lambda p: p[0])
        return pts
    return cached(f"ihist:{index}:{flag}", 3600, load)


def _single_quote(symbol):
    def load():
        q = nse_eq(symbol)
        p = q.get("priceInfo", {})
        return {
            "symbol": symbol,
            "lastPrice": p.get("lastPrice"),
            "change": p.get("change"),
            "pChange": p.get("pChange"),
            "prevClose": p.get("previousClose"),
        }
    return cached(f"q:{symbol}", 30, load)


def _safe(fn, *a, default=None):
    try:
        return fn(*a)
    except Exception as e:  # NSE hiccups should never break the whole response
        print("market:", fn.__name__, a, e)
        return default


@bp.get("/snapshot")
def snapshot():
    nifty = _safe(_nifty50, default=[]) or []
    by_change = sorted([r for r in nifty if r["pChange"] is not None], key=lambda r: r["pChange"], reverse=True)
    return jsonify({
        "nifty50": nifty,
        "gainers": by_change[:10],
        "losers": list(reversed(by_change[-10:])),
        "mostActive": _safe(_most_active, default=[]),
        "indices": _safe(_indices, default=[]),
        "status": _safe(_status, default={}),
        "holidays": _safe(_holidays, default=[]),
        "serverTime": datetime.now(IST).isoformat(),
    })


@bp.post("/quotes")
def quotes():
    symbols = [s.upper() for s in (request.json or {}).get("symbols", []) if s][:80]
    us = [s for s in symbols if s.endswith(".US")]
    symbols = [s for s in symbols if not s.endswith(".US")]
    # 1) official prices from Upstox when the token is set
    from upstox import quotes as upstox_quotes
    out = _safe(upstox_quotes, symbols, default={}) or {}
    # 2) NSE website for anything Upstox didn't answer
    rest = [s for s in symbols if s not in out]
    qmap = (_safe(_quote_map, default={}) or {}) if rest else {}
    out.update({s: qmap[s] for s in rest if s in qmap})
    missing = [s for s in symbols if s not in out]
    for s, q in zip(missing, _pool.map(lambda s: _safe(_single_quote, s), missing)):
        if q and q.get("lastPrice") is not None:
            out[s] = q
    if us:  # US stocks priced in rupees (dollar price × USD/INR), dollar figures alongside
        from world import us_quotes
        out.update(us_quotes(us))
    return jsonify(out)


@bp.post("/history")
def history():
    body = request.json or {}
    symbols = [s.upper() for s in body.get("symbols", []) if s][:40]
    days = body.get("days", "1M")
    if days not in ("1D", "1W", "1M", "3M", "6M", "1Y", "3Y", "5Y"):
        days = "1M"
    def one(s):
        if s.endswith(".US"):  # US stocks: Yahoo history in dollars
            from world import yahoo_chart
            c = _safe(yahoo_chart, s[:-3], days, default=None)
            return c["points"] if c else []
        return _safe(_history, s, days, default=[])
    results = _pool.map(one, symbols)
    return jsonify(dict(zip(symbols, results)))


@bp.get("/index_history")
def index_history():
    index = request.args.get("index", "NIFTY 50")
    flag = request.args.get("flag", "1M")
    return jsonify(_safe(_index_history, index, flag, default=[]))


@bp.get("/holidays")
def holidays():
    """Trading holidays only (light; used by the Node order filler)."""
    return jsonify({"holidays": _safe(_holidays, default=[]), "serverTime": datetime.now(IST).isoformat()})


# ---- IPOs (for the IPO simulator) ----
def _d(s, fmt):
    try:
        return datetime.strptime(str(s).strip().title(), fmt).strftime("%Y-%m-%d")
    except (TypeError, ValueError):
        return None


def _band(text):
    nums = [float(x) for x in __import__("re").findall(r"\d+(?:\.\d+)?", str(text or ""))]
    return (min(nums), max(nums)) if nums else (None, None)


def _ipo_row(r, status):
    low, high = _band(r.get("issuePrice") or r.get("priceRange"))
    sub = r.get("noOfTime")
    return {
        "symbol": r.get("symbol"),
        "company": r.get("companyName") or r.get("company"),
        "low": low, "high": high,
        "start": _d(r.get("issueStartDate") or r.get("ipoStartDate"), "%d-%b-%Y"),
        "end": _d(r.get("issueEndDate") or r.get("ipoEndDate"), "%d-%b-%Y"),
        "subscription": _num(sub),
        "issueSize": _num(r.get("issueSize")),
        "status": status,
    }


def _ipos():
    def load():
        cur = nsefetch(NSE + "ipo-current-issue") or []
        up = nsefetch(NSE + "all-upcoming-issues?category=ipo") or []
        past = nsefetch(NSE + "public-past-issues") or []
        current = [_ipo_row(r, "open") for r in cur if r.get("series") == "EQ"]
        upcoming = [_ipo_row(r, "upcoming") for r in up if r.get("series") in ("Equity", "EQ")]
        cutoff = (datetime.now(IST) - timedelta(days=45)).strftime("%Y-%m-%d")
        recent = []
        for r in past:
            if r.get("securityType") != "Equity":
                continue
            row = _ipo_row(r, "listed")
            row["listingDate"] = _d(r.get("listingDate"), "%d-%b-%Y")
            row["issuePrice"] = _num(r.get("issuePrice"))
            if row["listingDate"] and row["listingDate"] >= cutoff:
                recent.append(row)
            elif row["end"] and row["end"] >= cutoff and not row["listingDate"]:
                row["status"] = "closed"
                recent.append(row)
        return {"current": current, "upcoming": upcoming, "recent": recent[:20]}
    return cached("ipos", 900, load)


@bp.get("/ipos")
def ipos():
    return jsonify(_safe(_ipos, default={"current": [], "upcoming": [], "recent": []}) or {})
