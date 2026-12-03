"""Upstox market data (official NSE / BSE / MCX prices) with the 1-year read-only Analytics Token.

Token: UPSTOX_ANALYTICS_TOKEN in server/.env. When it is missing or Upstox fails, callers fall back to the
NSE website scraping in market.py, so the app keeps working.
All calls are batched (up to 500 instruments per request) and cached briefly, so the number of Upstox
requests stays the same no matter how many people use the app.
"""
import gzip
import json
import time
import urllib.parse
import urllib.request
from datetime import datetime

from market import cached, _safe, IST
from world import _env

API = "https://api.upstox.com/v3"
MASTER = "https://assets.upstox.com/market-quote/instruments/exchange/{}.json.gz"


def enabled():
    return bool(_env("UPSTOX_ANALYTICS_TOKEN"))


def _get(path, params=None, timeout=8):
    q = ("?" + urllib.parse.urlencode(params, safe="|,")) if params else ""
    req = urllib.request.Request(API + path + q, headers={
        "Authorization": "Bearer " + _env("UPSTOX_ANALYTICS_TOKEN"), "Accept": "application/json",
        "User-Agent": "StockVoyager/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        d = json.loads(r.read().decode())
    if d.get("status") != "success":
        raise RuntimeError(f"upstox: {d}")
    return d["data"]


# ---- instrument master (public file, refreshed twice a day) ----
MCX_ITEMS = [  # underlying, display name, unit of the MCX price
    ("GOLD", "Gold", "₹ per 10 g"), ("SILVER", "Silver", "₹ per kg"), ("CRUDEOIL", "Crude oil", "₹ per barrel"),
    ("NATURALGAS", "Natural gas", "₹ per mmBtu"), ("COPPER", "Copper", "₹ per kg"), ("ZINC", "Zinc", "₹ per kg"),
]


def instruments():
    def load():
        def fetch(ex):
            raw = urllib.request.urlopen(MASTER.format(ex), timeout=60).read()
            return json.loads(gzip.decompress(raw))
        nse = {x["trading_symbol"]: x["instrument_key"] for x in fetch("NSE") if x.get("segment") == "NSE_EQ"}
        now_ms = time.time() * 1000
        mcx = {}
        for x in fetch("MCX"):
            u = x.get("underlying_symbol")
            if x.get("instrument_type") != "FUT" or u not in dict((m[0], 1) for m in MCX_ITEMS):
                continue
            if x.get("expiry", 0) < now_ms + 3 * 86400000:  # skip contracts about to expire (thin trading)
                continue
            if u not in mcx or x["expiry"] < mcx[u]["expiry"]:
                mcx[u] = {"key": x["instrument_key"], "expiry": x["expiry"], "contract": x.get("trading_symbol")}
        return {"nse": nse, "mcx": mcx}
    return cached("upstox:master", 12 * 3600, load)


# ---- prices ----
_ltp_cache = {}  # instrument_key -> (time, row)


def ltp(keys, max_age=10):
    """Last price and previous close for instrument keys, batched and cached for a few seconds."""
    now = time.time()
    need = [k for k in keys if k not in _ltp_cache or now - _ltp_cache[k][0] > max_age]
    for i in range(0, len(need), 450):
        chunk = need[i:i + 450]
        data = _get("/market-quote/ltp", {"instrument_key": ",".join(chunk)})
        for row in data.values():
            _ltp_cache[row["instrument_token"]] = (now, row)
    return {k: _ltp_cache[k][1] for k in keys if k in _ltp_cache}


def _shape(sym, row):
    lp, cp = row.get("last_price"), row.get("cp")
    ch = round(lp - cp, 2) if lp is not None and cp else None
    return {"symbol": sym, "lastPrice": lp, "prevClose": cp, "change": ch,
            "pChange": round(ch / cp * 100, 2) if ch is not None else None, "source": "upstox"}


def quotes(symbols):
    """NSE stock/ETF quotes by symbol: {symbol: {lastPrice, change, pChange, prevClose}}."""
    if not enabled() or not symbols:
        return {}
    nse = instruments()["nse"]
    keys = {nse[s]: s for s in symbols if s in nse}
    rows = ltp(list(keys))
    return {keys[k]: _shape(keys[k], r) for k, r in rows.items() if r.get("last_price")}


def intraday(key):
    """Today's 5-minute closes for a sparkline."""
    def load():
        d = _get(f"/historical-candle/intraday/{urllib.parse.quote(key, safe='')}/minutes/5")
        return [c[4] for c in reversed(d.get("candles", []))]
    return cached(f"upstox:intra:{key}", 300, load)


INDICES = [  # instrument key, name, about
    ("BSE_INDEX|SENSEX", "SENSEX", "BSE · India's 30 biggest companies"),
    ("NSE_INDEX|Nifty 50", "NIFTY 50", "NSE · India's 50 biggest companies"),
    ("NSE_INDEX|Nifty Bank", "NIFTY BANK", "NSE · banks"),
    ("NSE_INDEX|Nifty IT", "NIFTY IT", "NSE · software and IT services"),
    ("NSE_INDEX|India VIX", "INDIA VIX", "Fear gauge: expected NIFTY swings"),
]


def indices():
    rows = ltp([k for k, _, _ in INDICES], max_age=15)
    out = []
    for key, name, about in INDICES:
        r = rows.get(key)
        if not r:
            continue
        q = _shape(name, r)
        out.append({"symbol": key, "name": name, "about": about, "price": q["lastPrice"], "change": q["change"],
                    "pChange": q["pChange"], "currency": "INR", "spark": _safe(intraday, key, default=[]) or [], "source": "upstox"})
    return out


def mcx():
    m = instruments()["mcx"]
    rows = ltp([v["key"] for v in m.values()], max_age=15)
    out = []
    for u, name, unit in MCX_ITEMS:
        c = m.get(u)
        r = c and rows.get(c["key"])
        if not r:
            continue
        q = _shape(u, r)
        exp = datetime.fromtimestamp(c["expiry"] / 1000, IST).strftime("%d %b")
        out.append({"symbol": c["key"], "name": name, "about": f"MCX futures, {exp} contract", "price": q["lastPrice"],
                    "change": q["change"], "pChange": q["pChange"], "inr": q["lastPrice"], "inrUnit": unit,
                    "spark": _safe(intraday, c["key"], default=[]) or [], "source": "upstox"})
    return out
