// Lightweight multi-series line chart (SVG) with a hover crosshair. Theme-aware via CSS vars.
import React, { useMemo, useRef, useState } from "react";
import { isNum } from "../../utils/format";

/**
 * series: [{ name, color, points: [[ts, value], ...], dashed? }]
 * format: value -> string (axis + tooltip)
 */
export default function LineChart({ series, height = 240, format = (v) => v.toFixed(1), area = false, zeroLine = false }) {
    const wrap = useRef(null);
    const [hover, setHover] = useState(null);
    const W = 640, H = height, L = 48, R = 12, T = 12, B = 26;

    const { xs, ymin, ymax, ticks, months } = useMemo(() => {
        const all = series.flatMap((s) => s.points);
        const xs = all.map((p) => p[0]);
        const ys = all.map((p) => p[1]).filter(isNum);
        let ymin = Math.min(...ys), ymax = Math.max(...ys);
        if (zeroLine) { ymin = Math.min(ymin, 0); ymax = Math.max(ymax, 0); }
        const pad = (ymax - ymin) * 0.12 || 1;
        ymin -= pad; ymax += pad;
        const step = niceStep((ymax - ymin) / 4);
        const ticks = [];
        for (let v = Math.ceil(ymin / step) * step; v <= ymax; v += step) ticks.push(+v.toFixed(6));
        const x0 = Math.min(...xs), x1 = Math.max(...xs);
        const months = [];
        const d = new Date(x0); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() + 1);
        const span = (x1 - x0) / 86400000;
        const every = span > 300 ? 2 : 1;
        for (let i = 0; d.getTime() <= x1; i++, d.setMonth(d.getMonth() + 1)) if (i % every === 0) months.push(d.getTime());
        if (span < 40) { months.length = 0; for (let t = x0; t <= x1; t += 7 * 86400000) months.push(t); }
        return { xs: [x0, x1], ymin, ymax, ticks, months };
    }, [series, zeroLine]);

    if (!series.length || !series[0].points.length) return null;
    const sx = (t) => L + ((t - xs[0]) / (xs[1] - xs[0] || 1)) * (W - L - R);
    const sy = (v) => T + (1 - (v - ymin) / (ymax - ymin || 1)) * (H - T - B);
    const path = (pts) => pts.filter((p) => isNum(p[1])).map((p, i) => `${i ? "L" : "M"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ");

    const onMove = (e) => {
        const r = wrap.current.getBoundingClientRect();
        const t = xs[0] + ((((e.clientX - r.left) / r.width) * W - L) / (W - L - R)) * (xs[1] - xs[0]);
        const near = series.map((s) => s.points.reduce((b, p) => (Math.abs(p[0] - t) < Math.abs(b[0] - t) ? p : b), s.points[0]));
        setHover({ t: near[0][0], vals: near });
    };

    return (
        <div ref={wrap} className="relative w-full select-none" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label={series.map((s) => s.name).join(" vs ")}>
                {ticks.map((v) => (
                    <g key={v}>
                        <line x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} stroke="rgb(var(--line))" strokeWidth="1" strokeDasharray={v === 0 && zeroLine ? "0" : "3 4"} />
                        <text x={L - 8} y={sy(v) + 4} textAnchor="end" fontSize="11" fill="rgb(var(--muted))" className="tnum">{format(v)}</text>
                    </g>
                ))}
                {months.map((t) => (
                    <text key={t} x={Math.min(sx(t), W - R)} y={H - 6} textAnchor={sx(t) > W - R - 24 ? "end" : sx(t) < L + 20 ? "start" : "middle"} fontSize="11" fill="rgb(var(--muted))">
                        {new Date(t).toLocaleDateString("en-IN", xs[1] - xs[0] < 40 * 86400000 ? { day: "numeric", month: "short" } : { month: "short", year: "2-digit" })}
                    </text>
                ))}
                {series.map((s, i) => (
                    <g key={s.name}>
                        {area && i === 0 && (
                            <path d={`${path(s.points)} L${sx(s.points[s.points.length - 1][0])},${H - B} L${sx(s.points[0][0])},${H - B} Z`} fill={s.color} opacity="0.08" />
                        )}
                        <path d={path(s.points)} fill="none" stroke={s.color} strokeWidth={i === 0 ? 2 : 1.6} strokeDasharray={s.dashed ? "5 4" : undefined} strokeLinejoin="round" strokeLinecap="round" />
                        {(() => { const p = s.points[s.points.length - 1]; return <circle cx={sx(p[0])} cy={sy(p[1])} r="3.5" fill={s.color} />; })()}
                    </g>
                ))}
                {hover && (
                    <g>
                        <line x1={sx(hover.t)} x2={sx(hover.t)} y1={T} y2={H - B} stroke="rgb(var(--faint))" strokeWidth="1" />
                        {hover.vals.map((p, i) => <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r="4" fill="rgb(var(--surface))" stroke={series[i].color} strokeWidth="2" />)}
                    </g>
                )}
            </svg>
            {hover && (
                <div className="pointer-events-none absolute top-2 z-10 rounded-xl border border-line bg-surface/95 backdrop-blur px-3 py-2 shadow-pop text-xs"
                    style={{ left: `${Math.min(70, Math.max(2, (sx(hover.t) / W) * 100 - 10))}%` }}>
                    <div className="text-muted mb-1">{new Date(hover.t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</div>
                    {hover.vals.map((p, i) => (
                        <div key={i} className="flex items-center gap-2 tnum">
                            <span className="w-2 h-2 rounded-full" style={{ background: series[i].color }} />
                            <span className="text-muted">{series[i].name}</span>
                            <span className="ml-auto font-medium text-ink pl-3">{format(p[1])}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function niceStep(raw) {
    const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    const n = raw / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
