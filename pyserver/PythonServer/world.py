"""World markets: US stocks (Finnhub), Sensex + global indices + commodities (Yahoo chart API, unofficial),
USD→INR (Frankfurter / ECB daily rates). Every call is cached so many users share the same few requests.

US symbols use the suffix ".US" inside StockVoyager (e.g. AAPL.US) so they never clash with NSE symbols.
Prices for trading are returned in rupees (USD price × USD/INR) with the dollar price alongside.
"""
import json
import os
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

from flask import Blueprint, jsonify, request

from market import cached, _safe, IST

bp = Blueprint("world", __name__, url_prefix="/market/world")
UA = {"User-Agent": "Mozilla/5.0 (StockVoyager learning app)"}
_pool = ThreadPoolExecutor(max_workers=8)


def _env(name):
    """Read a key from the environment, else from server/.env (one shared config file)."""
    if os.environ.get(name):
        return os.environ[name]
    path = os.path.join(os.path.dirname(__file__), "..", "..", "server", ".env")
    try:
        with open(path) as f:
            for line in f:
                if line.startswith(name + "="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    except OSError:
        pass
    return ""


def _get(url, headers=None, timeout=8):
    req = urllib.request.Request(url, headers={**UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


# ---- USD → INR ----
def usd_inr():
    def load():
        d = _get("https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR")
        return {"rate": float(d["rates"]["INR"]), "date": d.get("date")}
    return cached("fx:usdinr", 3600, load)


# ---- US stocks (Finnhub free: ~60 calls/min, so each symbol is cached for a minute) ----
US_STOCKS = [
    ("AAPL", "Apple"), ("MSFT", "Microsoft"), ("NVDA", "NVIDIA"), ("GOOGL", "Alphabet (Google)"), ("AMZN", "Amazon"),
    ("META", "Meta Platforms"), ("TSLA", "Tesla"), ("AVGO", "Broadcom"), ("NFLX", "Netflix"), ("AMD", "Advanced Micro Devices"),
    ("ADBE", "Adobe"), ("CRM", "Salesforce"), ("INTC", "Intel"), ("ORCL", "Oracle"), ("COST", "Costco"),
    ("PEP", "PepsiCo"), ("KO", "Coca-Cola"), ("JPM", "JPMorgan Chase"), ("V", "Visa"), ("DIS", "Walt Disney"),
    ("QQQ", "Invesco QQQ (Nasdaq-100 ETF)"), ("SPY", "SPDR S&P 500 ETF"),
]
US_NAMES = dict(US_STOCKS)


def us_quote(sym):
    sym = sym.upper().replace(".US", "")

    def load():
        key = _env("FINNHUB_API_KEY")
        if not key:
            return None
        q = _get(f"https://finnhub.io/api/v1/quote?symbol={urllib.parse.quote(sym)}", {"X-Finnhub-Token": key})
        if not q or not q.get("c"):
            return None
        fx = usd_inr()["rate"]
        return {
            "symbol": f"{sym}.US",
            "name": US_NAMES.get(sym),
            "currency": "USD",
            "usd": q["c"], "usdChange": q.get("d"), "pChange": q.get("dp"),
            "usdPrevClose": q.get("pc"), "usdHigh": q.get("h"), "usdLow": q.get("l"), "usdOpen": q.get("o"),
            "fx": fx,
            # rupee figures, used for trading and the portfolio
            "lastPrice": round(q["c"] * fx, 2),
            "change": round((q.get("d") or 0) * fx, 2),
            "prevClose": round((q.get("pc") or 0) * fx, 2),
            "time": q.get("t"),
        }
    return cached(f"us:{sym}", 60, load)


def us_quotes(symbols):
    out = {}
    for s, q in zip(symbols, _pool.map(lambda s: _safe(us_quote, s), symbols)):
        if q:
            out[s] = q
    return out


# ---- Yahoo chart API (unofficial; used for indices, commodities and US price history) ----
_RANGE = {"1D": ("1d", "5m"), "1W": ("5d", "30m"), "1M": ("1mo", "1d"), "3M": ("3mo", "1d"), "6M": ("6mo", "1d"),
          "1Y": ("1y", "1d"), "3Y": ("3y", "1wk"), "5Y": ("5y", "1wk")}


def yahoo_chart(ysym, period="1M"):
    rng, interval = _RANGE.get(period, ("1mo", "1d"))

    def load():
        d = _get(f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(ysym)}?range={rng}&interval={interval}")
        r = d["chart"]["result"][0]
        closes = r["indicators"]["quote"][0].get("close") or []
        pts = [[t * 1000, round(c, 4)] for t, c in zip(r.get("timestamp") or [], closes) if c is not None]
        m = r["meta"]
        price = m.get("regularMarketPrice")
        prev = m.get("chartPreviousClose") if period != "1D" else m.get("previousClose") or m.get("chartPreviousClose")
        return {"price": price, "prevClose": prev, "currency": m.get("currency"), "points": pts}
    return cached(f"yc:{ysym}:{period}", 120 if period == "1D" else 1800, load)


def _day(ysym):
    """Today's price and change for an index or future (from the 5-minute chart)."""
    c = yahoo_chart(ysym, "1D")
    prev = c.get("prevClose")
    price = c.get("price")
    ch = round(price - prev, 4) if price is not None and prev else None
    return {"price": price, "change": ch, "pChange": round(ch / prev * 100, 2) if ch is not None else None,
            "currency": c.get("currency"), "spark": [p[1] for p in c["points"]][-60:]}


INDICES = [
    ("^BSESN", "SENSEX", "BSE · India's 30 biggest companies"),
    ("^NSEI", "NIFTY 50", "NSE · India's 50 biggest companies"),
    ("^NSEBANK", "NIFTY BANK", "NSE · banks"),
    ("^NDX", "NASDAQ 100", "US · 100 biggest Nasdaq companies"),
    ("^GSPC", "S&P 500", "US · 500 large companies"),
    ("^DJI", "DOW JONES", "US · 30 blue chips"),
]

OZ_G = 31.1035  # grams in a troy ounce
# (Yahoo symbol, name, what it is, how to show an Indian-style rupee price)
COMMODITIES = [
    ("GC=F", "Gold", "COMEX futures, $/troy oz", ("₹ per 10 g", lambda usd, fx: usd * fx * 10 / OZ_G)),
    ("SI=F", "Silver", "COMEX futures, $/troy oz", ("₹ per kg", lambda usd, fx: usd * fx * 1000 / OZ_G)),
    ("CL=F", "Crude oil (WTI)", "NYMEX futures, $/barrel", ("₹ per barrel", lambda usd, fx: usd * fx)),
    ("BZ=F", "Brent crude", "ICE futures, $/barrel", ("₹ per barrel", lambda usd, fx: usd * fx)),
    ("NG=F", "Natural gas", "NYMEX futures, $/mmBtu", ("₹ per mmBtu", lambda usd, fx: usd * fx)),
    ("HG=F", "Copper", "COMEX futures, $/lb", ("₹ per kg", lambda usd, fx: usd * fx * 2.20462)),
]


@bp.get("/overview")
def overview():
    fx = _safe(usd_inr, default=None)
    rate = fx["rate"] if fx else None

    def idx(row):
        ysym, name, about = row
        d = _safe(_day, ysym)
        return {"symbol": ysym, "name": name, "about": about, **(d or {})}

    def com(row):
        ysym, name, about, (unit, conv) = row
        d = _safe(_day, ysym)
        if not d or d.get("price") is None:
            return {"symbol": ysym, "name": name, "about": about}
        return {"symbol": ysym, "name": name, "about": about, **d,
                "inr": round(conv(d["price"], rate), 2) if rate else None, "inrUnit": unit}

    indices = list(_pool.map(idx, INDICES))
    commodities = list(_pool.map(com, COMMODITIES))
    # Indian indices and MCX commodities from Upstox (official) when available
    import upstox
    mcx = []
    if upstox.enabled():
        official = _safe(upstox.indices, default=[]) or []
        names = {i["name"] for i in official}
        indices = official + [i for i in indices if i["name"] not in names]
        mcx = _safe(upstox.mcx, default=[]) or []
    us = us_quotes([s for s, _ in US_STOCKS])
    return jsonify({
        "indices": indices,
        "commodities": commodities,
        "mcx": mcx,
        "upstox": upstox.enabled(),
        "us": [us.get(s) or {"symbol": f"{s}.US", "name": n} for s, n in US_STOCKS],
        "fx": fx,
        "finnhub": bool(_env("FINNHUB_API_KEY")),
        "serverTime": datetime.now(IST).isoformat(),
    })


@bp.get("/history")
def history():
    """Price history in the symbol's own currency. ?symbol=AAPL.US|^BSESN|GC=F&days=1M"""
    sym = request.args.get("symbol", "")
    period = request.args.get("days", "1M").upper()
    ysym = sym[:-3] if sym.upper().endswith(".US") else sym
    c = _safe(yahoo_chart, ysym, period, default=None)
    return jsonify(c["points"] if c else [])


@bp.get("/us/<sym>/profile")
def us_profile(sym):
    """Company profile, key metrics and recent news for a US stock (Finnhub free endpoints)."""
    s = sym.upper().replace(".US", "")
    key = _env("FINNHUB_API_KEY")

    def load():
        h = {"X-Finnhub-Token": key}
        prof = _safe(_get, f"https://finnhub.io/api/v1/stock/profile2?symbol={s}", h, default={}) or {}
        met = (_safe(_get, f"https://finnhub.io/api/v1/stock/metric?symbol={s}&metric=all", h, default={}) or {}).get("metric", {})
        today = datetime.now(IST).date()
        frm = today.fromordinal(today.toordinal() - 10)
        news = _safe(_get, f"https://finnhub.io/api/v1/company-news?symbol={s}&from={frm}&to={today}", h, default=[]) or []
        return {
            "profile": {k: prof.get(k) for k in ("name", "country", "exchange", "finnhubIndustry", "ipo", "marketCapitalization", "weburl", "logo")},
            "metrics": {k: met.get(k) for k in ("52WeekHigh", "52WeekLow", "peTTM", "epsTTM", "dividendYieldIndicatedAnnual", "beta", "52WeekPriceReturnDaily", "revenueGrowthTTMYoy", "netProfitMarginTTM")},
            "news": [{"title": n.get("headline"), "source": n.get("source"), "url": n.get("url"), "time": n.get("datetime")} for n in news[:8]],
        }
    data = cached(f"usprof:{s}", 3600, load) if key else {"profile": {}, "metrics": {}, "news": []}
    return jsonify({**data, "quote": _safe(us_quote, s)})


@bp.get("/search")
def search():
    """US stocks and ETFs matching a name or ticker (Finnhub symbol search), cached per query."""
    q = (request.args.get("q") or "").strip()[:40]
    key = _env("FINNHUB_API_KEY")
    if len(q) < 2 or not key:
        return jsonify([])

    def load():
        d = _get(f"https://finnhub.io/api/v1/search?q={urllib.parse.quote(q)}&exchange=US", {"X-Finnhub-Token": key})
        out = []
        for r in d.get("result", []):
            sym = r.get("symbol") or ""
            # plain listed tickers only (no share classes with dots, no warrants/units)
            if r.get("type") not in ("Common Stock", "ETP") or not sym or "." in sym or len(sym) > 5:
                continue
            if len(sym) == 5 and sym[-1] in "FY":  # over-the-counter foreign shares, not on NYSE/Nasdaq
                continue
            out.append({"symbol": f"{sym}.US", "ticker": sym, "name": (r.get("description") or sym).title(), "type": "ETF" if r.get("type") == "ETP" else "US stock"})
        return out[:6]
    return jsonify(_safe(cached, f"ussearch:{q.lower()}", 3600, load, default=[]) or [])
