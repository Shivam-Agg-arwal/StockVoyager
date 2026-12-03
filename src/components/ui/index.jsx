// Small, consistent building blocks for the premium-minimal screens.
import React from "react";
import { initials, pct, tone, isNum } from "../../utils/format";

export const cx = (...c) => c.filter(Boolean).join(" ");

export function Page({ children, className }) {
    return <div className={cx("min-h-full bg-page", className)}><div className="mx-auto w-full max-w-[1240px] px-4 md:px-8 py-6 md:py-8 flex flex-col gap-5">{children}</div></div>;
}

export function PageHeader({ title, subtitle, right }) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
                <h1 className="text-[22px] md:text-[26px] font-medium tracking-[-0.025em] text-ink">{title}</h1>
                {subtitle && <p className="text-sm text-muted mt-0.5">{subtitle}</p>}
            </div>
            {right}
        </div>
    );
}

export function Card({ children, className, as: As = "div", ...rest }) {
    return <As className={cx("bg-surface border border-line rounded-2xl shadow-card", className)} {...rest}>{children}</As>;
}

export function CardHead({ title, right, className }) {
    return (
        <div className={cx("flex items-center justify-between gap-3 mb-3", className)}>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
            {right}
        </div>
    );
}

export function Label({ children, className }) {
    return <div className={cx("label", className)}>{children}</div>;
}

export function Pill({ children, kind = "blue", className }) {
    const k = {
        blue: "bg-soft text-accent",
        up: "bg-upsoft text-up",
        down: "bg-downsoft text-down",
        gold: "bg-goldsoft text-gold",
        grey: "bg-sunken text-muted",
    }[kind];
    return <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-[2px] text-[10.5px] font-semibold tracking-[0.06em] uppercase whitespace-nowrap", k, className)}>{children}</span>;
}

export function Change({ value, abs, className, showAbs = true }) {
    return (
        <span className={cx("tnum font-medium", tone(value), className)}>
            {showAbs && isNum(abs) ? `${abs > 0 ? "+" : abs < 0 ? "−" : ""}${Math.abs(abs).toFixed(2)} ` : ""}
            {showAbs && isNum(abs) ? `(${pct(value)})` : pct(value)}
        </span>
    );
}

export function Segmented({ options, value, onChange, size = "md", className }) {
    return (
        <div role="tablist" className={cx("inline-flex bg-sunken rounded-[10px] p-[3px] gap-[2px]", className)}>
            {options.map((o) => {
                const val = typeof o === "string" ? o : o.value;
                const lab = typeof o === "string" ? o : o.label;
                const on = val === value;
                return (
                    <button key={val} role="tab" aria-selected={on} type="button" onClick={() => onChange(val)}
                        className={cx("rounded-[8px] font-medium transition-colors whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent",
                            size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-[13px]",
                            on ? "bg-surface text-ink shadow-[0_1px_2px_rgb(10_22_40/0.08)]" : "text-muted hover:text-ink")}>
                        {lab}
                    </button>
                );
            })}
        </div>
    );
}

export const Button = React.forwardRef(function Button({ children, kind = "primary", size = "md", className, ...rest }, ref) {
    const k = {
        primary: "text-white bg-gradient-to-b from-[#1a86ff] to-[#006BED] shadow-btn hover:brightness-105",
        buy: "text-white bg-gradient-to-b from-[#28b48c] to-[#1a8d6c] shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_6px_14px_-8px_rgb(31_157_122/0.7)] hover:brightness-105",
        sell: "text-white bg-gradient-to-b from-[#ef5a5e] to-[#d8393d] hover:brightness-105",
        ghost: "bg-surface text-ink border border-line hover:border-accent/40 hover:text-accent",
        quiet: "text-muted hover:text-ink hover:bg-sunken",
    }[kind];
    const s = { sm: "h-8 px-3 text-[12.5px] rounded-lg", md: "h-10 px-4 text-sm rounded-[10px]", lg: "h-11 px-5 text-[15px] rounded-xl" }[size];
    return (
        <button ref={ref} type="button" className={cx("inline-flex items-center justify-center gap-1.5 font-medium transition disabled:opacity-50 disabled:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent", k, s, className)} {...rest}>
            {children}
        </button>
    );
});

export function Logo({ text, size = 32, className }) {
    return (
        <span style={{ width: size, height: size, fontSize: Math.max(9, size * 0.32) }}
            className={cx("inline-grid place-items-center rounded-full bg-soft text-accent font-semibold tracking-[0.02em] shrink-0", className)}>
            {initials(text)}
        </span>
    );
}

/** points: [[ts, value], ...] or [value, ...] */
export function Sparkline({ points, width = 80, height = 24, stroke, fill = false, className, strokeWidth = 1.6 }) {
    const id = "g" + React.useId().replace(/:/g, "");
    const vals = (points || []).map((p) => (Array.isArray(p) ? p[1] : p)).filter(isNum);
    if (vals.length < 2) return <span style={{ width, height }} className={cx("inline-block rounded bg-sunken/70", className)} />;
    const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
    const pad = 2;
    const xy = vals.map((v, i) => [pad + (i * (width - pad * 2)) / (vals.length - 1), pad + (1 - (v - min) / span) * (height - pad * 2)]);
    const d = xy.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    const color = stroke || (vals[vals.length - 1] >= vals[0] ? "rgb(var(--up))" : "rgb(var(--down))");
    return (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden="true">
            {fill && (
                <>
                    <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".22" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
                    <path d={`${d} L${xy[xy.length - 1][0]},${height} L${xy[0][0]},${height} Z`} fill={`url(#${id})`} />
                </>
            )}
            <path d={d} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={xy[xy.length - 1][0]} cy={xy[xy.length - 1][1]} r={strokeWidth + 0.6} fill={color} />
        </svg>
    );
}

export function Skeleton({ className }) {
    return <span className={cx("block rounded-md bg-sunken animate-pulse", className)} />;
}

export function Empty({ icon, title, children, action }) {
    return (
        <div className="flex flex-col items-center text-center gap-2 py-10 px-4">
            {icon && <div className="w-12 h-12 rounded-2xl bg-soft text-accent grid place-items-center text-xl mb-1">{icon}</div>}
            <div className="font-medium text-ink">{title}</div>
            {children && <div className="text-sm text-muted max-w-[46ch]">{children}</div>}
            {action && <div className="mt-2">{action}</div>}
        </div>
    );
}

export function Progress({ value, className, barClass = "bg-accent" }) {
    return (
        <div className={cx("h-1.5 rounded-full bg-soft overflow-hidden", className)}>
            <div className={cx("h-full rounded-full transition-[width] duration-500", barClass)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
        </div>
    );
}

export function Stat({ label, value, sub, className, valueClass }) {
    return (
        <div className={cx("min-w-0", className)}>
            <Label>{label}</Label>
            <div className={cx("tnum text-[22px] font-medium tracking-[-0.03em] text-ink mt-1 truncate", valueClass)}>{value}</div>
            {sub && <div className="text-[13px] mt-0.5">{sub}</div>}
        </div>
    );
}

export function Pager({ page, pages, onPage }) {
    if (pages <= 1) return null;
    return (
        <div className="flex items-center justify-end gap-1 text-sm">
            <Button kind="quiet" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">←</Button>
            <span className="tnum text-muted px-2">{page} / {pages}</span>
            <Button kind="quiet" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">→</Button>
        </div>
    );
}

// Shown while a lazily loaded page's code arrives.
export function PageLoading() {
    return (
        <div className="grid place-items-center py-24" role="status" aria-label="Loading">
            <span className="w-6 h-6 rounded-full border-2 border-line border-t-accent animate-spin" />
        </div>
    );
}
