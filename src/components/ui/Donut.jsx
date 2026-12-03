// SVG donut with a centre label and hover highlight.
import React, { useState } from "react";

export default function Donut({ slices, size = 168, thickness = 22, center }) {
    const [hover, setHover] = useState(null);
    const total = slices.reduce((a, s) => a + s.value, 0) || 1;
    const r = (size - thickness) / 2, c = 2 * Math.PI * r;
    let offset = 0;
    const active = hover != null ? slices[hover] : null;
    return (
        <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Allocation by sector">
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--sunken))" strokeWidth={thickness} />
                {slices.map((s, i) => {
                    const len = (s.value / total) * c;
                    const el = (
                        <circle key={s.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color}
                            strokeWidth={hover === i ? thickness + 4 : thickness}
                            strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-offset}
                            transform={`rotate(-90 ${size / 2} ${size / 2})`}
                            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
                            style={{ transition: "stroke-width .15s" }} />
                    );
                    offset += len;
                    return el;
                })}
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center pointer-events-none">
                <div>
                    <div className="tnum text-lg font-medium tracking-[-0.02em]">{active ? `${((active.value / total) * 100).toFixed(0)}%` : center?.value}</div>
                    <div className="text-[11px] text-muted max-w-[90px] leading-tight">{active ? active.label : center?.label}</div>
                </div>
            </div>
        </div>
    );
}
