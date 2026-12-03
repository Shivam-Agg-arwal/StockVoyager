// Investment calculator (C1–C6): SIP, Lumpsum, Step-up SIP, Goal planner; typeable inputs + presets,
// year-by-year growth chart and table, inflation adjustment, scenario compare.
import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { inr, inrShort } from "../../../utils/format";
import { Page, PageHeader, Card, CardHead, Label, Segmented, Button, cx } from "../../ui";

const MODES = ["SIP", "Lumpsum", "Step-up SIP", "Goal planner"];

/** Month-by-month simulation; returns one row per year. SIP contributions at the start of each month. */
function simulate({ mode, amount, rate, years, stepUp = 0 }) {
    const i = rate / 100 / 12;
    let value = 0, invested = 0, monthly = amount;
    const rows = [];
    if (mode === "Lumpsum") {
        for (let y = 1; y <= years; y++) {
            invested = amount;
            value = amount * Math.pow(1 + rate / 100, y);
            rows.push({ year: y, invested, value });
        }
        return rows;
    }
    for (let y = 1; y <= years; y++) {
        for (let m = 0; m < 12; m++) {
            value = (value + monthly) * (1 + i);
            invested += monthly;
        }
        rows.push({ year: y, invested, value, monthly });
        if (mode === "Step-up SIP") monthly *= 1 + stepUp / 100;
    }
    return rows;
}

function sipNeeded(goal, rate, years) {
    const i = rate / 100 / 12, n = years * 12;
    return goal / ((((Math.pow(1 + i, n) - 1) / i) * (1 + i)) || 1);
}

function Field({ id, label, value, onChange, min, max, step = 1, prefix, suffix, presets, format = (v) => v }) {
    const pctFill = ((value - min) / (max - min)) * 100;
    return (
        <div>
            <div className="flex items-center justify-between gap-3">
                <label htmlFor={id} className="text-sm text-ink">{label}</label>
                <div className="flex items-center h-9 rounded-lg border border-line bg-sunken/60 focus-within:border-accent/40 focus-within:bg-surface px-2.5">
                    {prefix && <span className="text-muted text-sm mr-1">{prefix}</span>}
                    <input id={id} type="number" inputMode="decimal" value={value} min={min} max={max} step={step}
                        onChange={(e) => onChange(Math.min(max, Math.max(0, Number(e.target.value) || 0)))}
                        className="tnum w-24 bg-transparent text-right text-sm font-medium outline-none" />
                    {suffix && <span className="text-muted text-sm ml-1">{suffix}</span>}
                </div>
            </div>
            <input aria-label={`${label} slider`} type="range" min={min} max={max} step={step} value={Math.min(value, max)} onChange={(e) => onChange(Number(e.target.value))}
                className="w-full mt-3 accent-[#006BED] h-1.5 rounded-full appearance-none cursor-pointer"
                style={{ background: `linear-gradient(to right, rgb(var(--accent)) ${pctFill}%, rgb(var(--soft)) ${pctFill}%)` }} />
            {presets && (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {presets.map((p) => (
                        <button key={p} type="button" onClick={() => onChange(p)}
                            className={cx("h-7 px-2.5 rounded-full text-xs font-medium border transition", value === p ? "bg-soft text-accent border-accent/30" : "border-line text-muted hover:text-ink")}>
                            {format(p)}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

function GrowthBars({ rows, compare, inflation }) {
    const [hover, setHover] = useState(null);
    const W = 640, H = 240, L = 56, R = 8, T = 10, B = 24;
    const maxV = Math.max(...rows.map((r) => r.value), ...(compare || []).map((r) => r.value)) * 1.08 || 1;
    const bw = (W - L - R) / rows.length;
    const y = (v) => T + (1 - v / maxV) * (H - T - B);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxV);
    const every = Math.ceil(rows.length / 10);
    const cmpPath = compare && compare.map((r, i) => `${i ? "L" : "M"}${L + bw * (i + 0.5)},${y(r.value)}`).join(" ");
    const h = hover != null ? rows[hover] : null;
    return (
        <div className="relative">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Growth by year: amount invested and returns" onMouseLeave={() => setHover(null)}>
                {ticks.map((v) => (
                    <g key={v}>
                        <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="rgb(var(--line))" strokeDasharray={v ? "3 4" : "0"} />
                        <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="rgb(var(--muted))">{inrShort(v)}</text>
                    </g>
                ))}
                {rows.map((r, i) => {
                    const x = L + bw * i + bw * 0.18, w = bw * 0.64;
                    return (
                        <g key={r.year} onMouseEnter={() => setHover(i)}>
                            <rect x={L + bw * i} y={T} width={bw} height={H - T - B} fill="transparent" />
                            <rect x={x} y={y(r.value)} width={w} height={y(r.invested) - y(r.value)} rx={Math.min(3, w / 3)} fill="#1f9d7a" opacity={hover === i ? 1 : 0.85} />
                            <rect x={x} y={y(r.invested)} width={w} height={H - B - y(r.invested)} fill="rgb(var(--accent))" opacity={hover === i ? 1 : 0.85} />
                            {(i % every === 0 || i === rows.length - 1) && <text x={L + bw * (i + 0.5)} y={H - 6} textAnchor="middle" fontSize="11" fill="rgb(var(--muted))">{r.year}</text>}
                        </g>
                    );
                })}
                {cmpPath && <path d={cmpPath} fill="none" stroke="#e0a800" strokeWidth="2" strokeDasharray="5 4" />}
            </svg>
            {h && (
                <div className="pointer-events-none absolute top-2 right-2 rounded-xl border border-line bg-surface/95 backdrop-blur px-3 py-2 shadow-pop text-xs tnum min-w-[180px]">
                    <div className="text-muted mb-1">End of year {h.year}</div>
                    <div className="flex justify-between gap-4"><span className="text-muted">Invested</span><span>{inr(h.invested, { decimals: 0 })}</span></div>
                    <div className="flex justify-between gap-4"><span className="text-muted">Returns</span><span className="text-up">{inr(h.value - h.invested, { decimals: 0 })}</span></div>
                    <div className="flex justify-between gap-4 font-medium"><span>Value</span><span>{inr(h.value, { decimals: 0 })}</span></div>
                    {inflation > 0 && <div className="flex justify-between gap-4 text-muted"><span>In today's ₹</span><span>{inr(h.value / Math.pow(1 + inflation / 100, h.year), { decimals: 0 })}</span></div>}
                    {compare?.[hover] && <div className="flex justify-between gap-4 text-gold"><span>Scenario B</span><span>{inr(compare[hover].value, { decimals: 0 })}</span></div>}
                </div>
            )}
        </div>
    );
}

export default function Calculator() {
    const navigate = useNavigate();
    const [mode, setMode] = useState("SIP");
    const [amount, setAmount] = useState(5000);
    const [lump, setLump] = useState(100000);
    const [goal, setGoal] = useState(5000000);
    const [rate, setRate] = useState(12);
    const [years, setYears] = useState(15);
    const [stepUp, setStepUp] = useState(10);
    const [inflOn, setInflOn] = useState(false);
    const [inflation, setInflation] = useState(6);
    const [cmpOn, setCmpOn] = useState(false);
    const [rateB, setRateB] = useState(10);
    const [yearsB, setYearsB] = useState(15);
    const [showTable, setShowTable] = useState(false);

    const goalSip = mode === "Goal planner" ? sipNeeded(goal, rate, years) : 0;
    const params = useMemo(() => {
        if (mode === "Lumpsum") return { mode, amount: lump, rate, years };
        if (mode === "Goal planner") return { mode: "SIP", amount: goalSip, rate, years };
        return { mode, amount, rate, years, stepUp };
    }, [mode, amount, lump, rate, years, stepUp, goalSip]);
    const rows = useMemo(() => simulate(params), [params]);
    const compare = useMemo(() => (cmpOn ? simulate({ ...params, rate: rateB, years: yearsB }) : null), [cmpOn, params, rateB, yearsB]);
    // line for scenario B over the same years as the bars (holds its final value if B is shorter)
    const cmpAligned = compare ? rows.map((r, i) => compare[i] || compare[compare.length - 1]) : null;

    const last = rows[rows.length - 1] || { invested: 0, value: 0 };
    const real = inflOn ? last.value / Math.pow(1 + inflation / 100, years) : null;
    const lastB = compare?.[compare.length - 1];

    return (
        <Page>
            <PageHeader title="Investment calculator" subtitle="See how regular investing grows with compounding." />
            <Segmented options={MODES} value={mode} onChange={setMode} className="self-start max-w-full overflow-x-auto" />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[380px_1fr] items-start">
                <Card className="p-5 flex flex-col gap-6">
                    {mode === "Lumpsum" ? (
                        <Field id="calc-lump" label="One-time amount" prefix="₹" value={lump} onChange={setLump} min={1000} max={10000000} step={1000} presets={[50000, 100000, 500000, 1000000]} format={inrShort} />
                    ) : mode === "Goal planner" ? (
                        <Field id="calc-goal" label="Your goal" prefix="₹" value={goal} onChange={setGoal} min={100000} max={100000000} step={50000} presets={[1000000, 2500000, 5000000, 10000000]} format={inrShort} />
                    ) : (
                        <Field id="calc-amt" label="Monthly investment" prefix="₹" value={amount} onChange={setAmount} min={500} max={200000} step={500} presets={[1000, 5000, 10000, 25000]} format={inrShort} />
                    )}
                    {mode === "Step-up SIP" && <Field id="calc-step" label="Increase every year" suffix="%" value={stepUp} onChange={setStepUp} min={0} max={30} presets={[5, 10, 15]} format={(v) => `${v}%`} />}
                    <Field id="calc-rate" label="Expected return per year" suffix="%" value={rate} onChange={setRate} min={1} max={30} step={0.5} presets={[8, 10, 12, 15]} format={(v) => `${v}%`} />
                    <Field id="calc-years" label="Time period" suffix="yrs" value={years} onChange={(v) => setYears(Math.max(1, v))} min={1} max={40} presets={[5, 10, 15, 25]} format={(v) => `${v} yrs`} />

                    <div className="border-t border-line pt-4 flex flex-col gap-3">
                        <label className="flex items-center justify-between gap-3 text-sm cursor-pointer">
                            <span>Adjust for inflation</span>
                            <input type="checkbox" checked={inflOn} onChange={(e) => setInflOn(e.target.checked)} className="w-4 h-4 accent-[#006BED]" />
                        </label>
                        {inflOn && <Field id="calc-infl" label="Inflation per year" suffix="%" value={inflation} onChange={setInflation} min={0} max={12} step={0.5} />}
                        <label className="flex items-center justify-between gap-3 text-sm cursor-pointer">
                            <span>Compare with another scenario</span>
                            <input type="checkbox" checked={cmpOn} onChange={(e) => setCmpOn(e.target.checked)} className="w-4 h-4 accent-[#006BED]" />
                        </label>
                        {cmpOn && (
                            <div className="rounded-xl bg-goldsoft/60 p-3 flex flex-col gap-4">
                                <div className="text-xs font-semibold text-gold uppercase tracking-[0.1em]">Scenario B</div>
                                <Field id="calc-rate-b" label="Return per year" suffix="%" value={rateB} onChange={setRateB} min={1} max={30} step={0.5} />
                                <Field id="calc-years-b" label="Time period" suffix="yrs" value={yearsB} onChange={(v) => setYearsB(Math.max(1, v))} min={1} max={40} />
                            </div>
                        )}
                    </div>
                </Card>

                <div className="flex flex-col gap-4 min-w-0">
                    <Card className="p-5">
                        {mode === "Goal planner" && (
                            <div className="rounded-xl bg-soft p-4 mb-4">
                                <Label>To reach {inrShort(goal)} in {years} years</Label>
                                <div className="tnum text-[26px] font-medium tracking-[-0.03em] text-accent mt-1">{inr(goalSip, { decimals: 0 })}<span className="text-base text-muted font-normal"> / month</span></div>
                                <div className="text-[13px] text-muted">or {inr(goal / Math.pow(1 + rate / 100, years), { decimals: 0 })} invested once today</div>
                            </div>
                        )}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            <div><Label>You invest</Label><div className="tnum text-lg font-medium mt-1">{inr(last.invested, { decimals: 0 })}</div></div>
                            <div><Label>Returns</Label><div className="tnum text-lg font-medium mt-1 text-up">{inr(last.value - last.invested, { decimals: 0 })}</div></div>
                            <div><Label>Total value</Label><div className="tnum text-[22px] font-medium tracking-[-0.02em] mt-0.5">{inr(last.value, { decimals: 0 })}</div></div>
                            <div><Label>{inflOn ? "In today's money" : "Money multiplied"}</Label><div className="tnum text-lg font-medium mt-1">{inflOn ? inr(real, { decimals: 0 }) : `${(last.value / (last.invested || 1)).toFixed(2)}×`}</div></div>
                        </div>
                        {cmpOn && lastB && (
                            <div className="mt-4 rounded-xl border border-line p-3 text-sm flex flex-wrap items-center gap-x-4 gap-y-1">
                                <span className="text-gold font-medium">Scenario B: {rateB}% for {yearsB} yrs</span>
                                <span className="tnum">{inr(lastB.value, { decimals: 0 })}</span>
                                <span className={cx("tnum font-medium ml-auto", lastB.value >= last.value ? "text-up" : "text-down")}>
                                    {lastB.value >= last.value ? "+" : "−"}{inr(Math.abs(lastB.value - last.value), { decimals: 0 })} vs your plan
                                </span>
                            </div>
                        )}
                    </Card>

                    <Card className="p-5">
                        <CardHead title="Growth year by year" right={
                            <div className="flex items-center gap-3 text-xs text-muted">
                                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-accent" />Invested</span>
                                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#1f9d7a]" />Returns</span>
                                {cmpOn && <span className="flex items-center gap-1.5"><span className="w-3 border-t-2 border-dashed border-[#e0a800]" />Scenario B</span>}
                            </div>
                        } />
                        <GrowthBars rows={rows} compare={cmpAligned} inflation={inflOn ? inflation : 0} />
                        <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
                            <Button kind="quiet" size="sm" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>{showTable ? "Hide" : "Show"} year-by-year table</Button>
                            <Button onClick={() => navigate("/dashboard/tradeCenter")}>Start investing →</Button>
                        </div>
                        {showTable && (
                            <div className="overflow-x-auto mt-3 max-h-[360px] overflow-y-auto rounded-xl border border-line">
                                <table className="w-full text-sm tnum">
                                    <thead className="sticky top-0 bg-surface">
                                        <tr>{["Year", mode === "Lumpsum" ? "" : "Monthly", "Invested", "Value", "Gain", inflOn ? "Today's ₹" : ""].map((h, i) => <th key={i} className={cx("label font-medium py-2 px-3", i ? "text-right" : "text-left")}>{h}</th>)}</tr>
                                    </thead>
                                    <tbody>
                                        {rows.map((r) => (
                                            <tr key={r.year} className="border-t border-line">
                                                <td className="py-2 px-3">{r.year}</td>
                                                <td className="px-3 text-right text-muted">{r.monthly ? inr(r.monthly, { decimals: 0 }) : ""}</td>
                                                <td className="px-3 text-right">{inr(r.invested, { decimals: 0 })}</td>
                                                <td className="px-3 text-right font-medium">{inr(r.value, { decimals: 0 })}</td>
                                                <td className="px-3 text-right text-up">{inr(r.value - r.invested, { decimals: 0 })}</td>
                                                <td className="px-3 text-right text-muted">{inflOn ? inr(r.value / Math.pow(1 + inflation / 100, r.year), { decimals: 0 }) : ""}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>
                </div>
            </div>
        </Page>
    );
}
