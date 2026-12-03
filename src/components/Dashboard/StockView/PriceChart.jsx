// S3: price chart with Line / Candles, periods 1D–5Y, area fill, hover readout.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { PY_URL, useHistory } from "../../../api/market";
import { inr, pct, tone, isNum } from "../../../utils/format";
import { Segmented, Skeleton, cx } from "../../ui";

const PERIODS = ["1D", "1W", "1M", "3M", "1Y", "5Y"];
const CANDLE_OK = ["1M", "3M", "1Y"];

function useCandles(symbol, period, on) {
    const [state, set] = useState({});
    useEffect(() => {
        if (!on) return;
        let alive = true;
        set((s) => ({ ...s, [period]: s[period] || null }));
        fetch(`${PY_URL}/market/stock/${symbol}/candles?period=${period}`).then((r) => r.json())
            .then((d) => alive && set((s) => ({ ...s, [period]: Array.isArray(d) ? d : [] }))).catch(() => alive && set((s) => ({ ...s, [period]: [] })));
        return () => { alive = false; };
    }, [symbol, period, on]);
    return state[period];
}

function niceTicks(min, max, n = 4) {
    const raw = (max - min) / n || 1, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    const out = [];
    for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(+v.toFixed(6));
    return out;
}

export default function PriceChart({ symbol, prevClose, currency = "INR" }) {
    const usd = currency === "USD";
    // US stocks are charted in dollars; candles come from NSE only
    const money = (n, o) => (usd ? `${o?.sign && n > 0 ? "+" : n < 0 ? "−" : ""}$${Math.abs(n).toFixed(2)}` : inr(n, o));
    const [period, setPeriod] = useState("1Y");
    const [mode, setMode] = useState("Line");
    const candleMode = !usd && mode === "Candles" && CANDLE_OK.includes(period);
    const hist = useHistory([symbol], period)[symbol];
    const candles = useCandles(symbol, period, candleMode);
    const wrap = useRef(null);
    const [hover, setHover] = useState(null);

    // NSE intraday timestamps are IST wall-clock encoded as UTC; keep 9:15–15:30 (drop the post-close session)
    const inSession = (t) => { const d = new Date(t), m = d.getUTCHours() * 60 + d.getUTCMinutes(); return m >= 555 && m <= 930; };
    const pts = candleMode ? (candles || []).map((c) => [c[0], c[4], c])
        : (hist || []).filter((p) => period !== "1D" || inSession(p[0])).map((p) => [p[0], p[1]]);
    const loading = candleMode ? candles == null : hist == null;

    const W = 760, H = 300, L = 8, R = 62, T = 14, B = 26;
    const geo = useMemo(() => {
        if (pts.length < 2) return null;
        const lows = pts.map((p) => (p[2] ? p[2][3] : p[1])), highs = pts.map((p) => (p[2] ? p[2][2] : p[1]));
        let min = Math.min(...lows), max = Math.max(...highs);
        if (period === "1D" && isNum(prevClose)) { min = Math.min(min, prevClose); max = Math.max(max, prevClose); }
        const pad = (max - min) * 0.08 || 1;
        return { min: min - pad, max: max + pad, x0: pts[0][0], x1: pts[pts.length - 1][0] };
    }, [pts, period, prevClose]);

    const toolbar = (summary) => (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="tnum text-sm">{summary}</div>
            <div className="flex flex-wrap gap-2">
                <Segmented size="sm" options={PERIODS} value={period} onChange={(p) => { setPeriod(p); setHover(null); }} />
                {!usd && <Segmented size="sm" options={["Line", "Candles"]} value={mode} onChange={setMode} />}
            </div>
        </div>
    );
    if (loading) return <div>{toolbar(<span className="text-muted">Loading {period}…</span>)}<Skeleton className="h-[300px]" /></div>;
    if (!geo) return <div>{toolbar(null)}<div className="h-[300px] grid place-items-center text-sm text-muted">No price history for this period from NSE.</div></div>;

    const n = pts.length;
    const sx = (i) => L + (i / (n - 1)) * (W - L - R);
    const sy = (v) => T + (1 - (v - geo.min) / (geo.max - geo.min)) * (H - T - B);
    const first = period === "1D" && isNum(prevClose) ? prevClose : pts[0][1];
    const last = pts[n - 1][1];
    const up = last >= first;
    const color = up ? "rgb(var(--up))" : "rgb(var(--down))";
    const line = pts.map((p, i) => `${i ? "L" : "M"}${sx(i).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ");
    const ticks = niceTicks(geo.min, geo.max);
    const fmtX = (t) => {
        const d = new Date(t);
        if (period === "1D") return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
        if (period === "5Y" || period === "1Y") return d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
        return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    };
    const xLabels = [0, Math.floor(n / 4), Math.floor(n / 2), Math.floor((3 * n) / 4), n - 1];
    const hp = hover != null ? pts[hover] : null;
    const change = last - first;

    const onMove = (e) => {
        const r = wrap.current.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * W;
        setHover(Math.max(0, Math.min(n - 1, Math.round(((x - L) / (W - L - R)) * (n - 1)))));
    };

    return (
        <div>
            {toolbar(<>{hp ? (
                        <span className="text-muted">
                            {new Date(hp[0]).toLocaleString("en-IN", period === "1D" ? { hour: "numeric", minute: "2-digit", timeZone: "UTC" } : { day: "numeric", month: "short", year: "numeric" })} ·{" "}
                            {hp[2] ? <span className="text-ink">O {inr(hp[2][1])} · H {inr(hp[2][2])} · L {inr(hp[2][3])} · C {inr(hp[2][4])}</span> : <span className="text-ink font-medium">{money(hp[1])}</span>}
                        </span>
                    ) : (
                        <span><span className={cx("font-medium", tone(change))}>{money(change, { sign: true })} ({pct((change / first) * 100)})</span> <span className="text-muted">over {period === "1D" ? "today" : period}</span></span>
                    )}</>)}
            {!usd && mode === "Candles" && !CANDLE_OK.includes(period) && <div className="text-xs text-muted mb-2">Candles are available for 1M, 3M and 1Y. Showing the line.</div>}
            <div ref={wrap} className="relative select-none" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label={`${symbol} price, ${period}`}>
                    <defs><linearGradient id="pc-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".18" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
                    {ticks.map((v) => (
                        <g key={v}>
                            <line x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} stroke="rgb(var(--line))" strokeDasharray="3 4" />
                            <text x={W - R + 8} y={sy(v) + 4} fontSize="11" fill="rgb(var(--muted))" className="tnum">{v >= 1000 ? v.toLocaleString("en-IN", { maximumFractionDigits: 0 }) : v.toFixed(v < 10 ? 2 : 1)}</text>
                        </g>
                    ))}
                    {period === "1D" && isNum(prevClose) && (
                        <g><line x1={L} x2={W - R} y1={sy(prevClose)} y2={sy(prevClose)} stroke="rgb(var(--faint))" strokeDasharray="2 3" />
                            <text x={L + 4} y={sy(prevClose) - 5} fontSize="10" fill="rgb(var(--muted))">Prev close {prevClose}</text></g>
                    )}
                    {xLabels.map((i, k) => (
                        <text key={k} x={sx(i)} y={H - 6} fontSize="11" fill="rgb(var(--muted))" textAnchor={k === 0 ? "start" : k === 4 ? "end" : "middle"}>{fmtX(pts[i][0])}</text>
                    ))}
                    {candleMode ? (
                        pts.map((p, i) => {
                            const [, o, h, l, c] = p[2];
                            const w = Math.max(1.5, ((W - L - R) / n) * 0.62);
                            const col = c >= o ? "rgb(var(--up))" : "rgb(var(--down))";
                            return (
                                <g key={p[0]}>
                                    <line x1={sx(i)} x2={sx(i)} y1={sy(h)} y2={sy(l)} stroke={col} strokeWidth="1" />
                                    <rect x={sx(i) - w / 2} y={sy(Math.max(o, c))} width={w} height={Math.max(1, Math.abs(sy(o) - sy(c)))} fill={col} rx="0.8" />
                                </g>
                            );
                        })
                    ) : (
                        <>
                            <path d={`${line} L${sx(n - 1)},${H - B} L${sx(0)},${H - B} Z`} fill="url(#pc-fill)" />
                            <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
                            <circle cx={sx(n - 1)} cy={sy(last)} r="3.5" fill={color} />
                        </>
                    )}
                    {hp && (
                        <g>
                            <line x1={sx(hover)} x2={sx(hover)} y1={T} y2={H - B} stroke="rgb(var(--faint))" />
                            <line x1={L} x2={W - R} y1={sy(hp[1])} y2={sy(hp[1])} stroke="rgb(var(--faint))" strokeDasharray="2 3" />
                            <circle cx={sx(hover)} cy={sy(hp[1])} r="4" fill="rgb(var(--surface))" stroke={color} strokeWidth="2" />
                        </g>
                    )}
                </svg>
            </div>
        </div>
    );
}
