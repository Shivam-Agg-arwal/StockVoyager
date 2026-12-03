// Who Gets More (WG1–WG6): two investors, real monthly compounding to age 60, in rupees.
// Pick the winner, watch the race, read the one-line lesson. 5 rounds, 2 credits per correct pick.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { addCredits } from "../../../../../api/me";
import { GameShell, ResultCard } from "../../GameShell";
import { Card, Button, Pill, Label, Progress, cx } from "../../../../ui";
import { inr, inrShort } from "../../../../../utils/format";

const ROUNDS = 5;
const END_AGE = 60;
const PEOPLE = [
    { name: "Devika", color: "#006BED" }, { name: "Aarav", color: "#1f9d7a" }, { name: "Priya", color: "#7a5af8" },
    { name: "Rajesh", color: "#e0a800" }, { name: "Ishan", color: "#e0464a" }, { name: "Arjun", color: "#0096FF" },
    { name: "Meera", color: "#d6457a" }, { name: "Kabir", color: "#3E5C80" },
];

const rnd = (a, b, step = 1) => a + Math.round((Math.random() * (b - a)) / step) * step;

/** Year-end values from start age to 60. SIP at start of each month, monthly compounding. */
function path(p) {
    const i = p.rate / 100 / 12;
    let v = p.lump;
    const pts = [[p.start, v]];
    for (let age = p.start + 1; age <= END_AGE; age++) {
        for (let m = 0; m < 12; m++) v = (v + p.sip) * (1 + i);
        pts.push([age, v]);
    }
    return pts;
}
const finalOf = (p) => path(p).at(-1)[1];
const invested = (p) => p.lump + p.sip * 12 * (END_AGE - p.start);

// Each round stresses one idea so the lesson is clear, but the numbers are random.
const SCENARIOS = [
    () => { const sip = rnd(3000, 12000, 500), rate = rnd(10, 13, 0.5), s = rnd(22, 27); return [{ start: s, sip, rate, lump: 0 }, { start: s + rnd(6, 11), sip: Math.round(sip * rnd(13, 19) / 10 / 500) * 500, rate, lump: 0 }]; },
    () => { const s = rnd(24, 32); return [{ start: s, sip: rnd(4000, 8000, 500), rate: rnd(12, 14, 0.5), lump: 0 }, { start: s, sip: rnd(9000, 15000, 500), rate: rnd(6, 8, 0.5), lump: 0 }]; },
    () => { const s = rnd(25, 30), rate = rnd(10, 12, 0.5); return [{ start: s, sip: 0, rate, lump: rnd(4, 9) * 100000 }, { start: s, sip: rnd(3000, 7000, 500), rate, lump: 0 }]; },
    () => [{ start: rnd(22, 35), sip: rnd(2000, 20000, 500), rate: rnd(7, 14, 0.5), lump: rnd(0, 3) * 100000 }, { start: rnd(22, 35), sip: rnd(2000, 20000, 500), rate: rnd(7, 14, 0.5), lump: rnd(0, 3) * 100000 }],
];

function makeRound(n) {
    let pair, guard = 0;
    do {
        const sc = SCENARIOS[n % SCENARIOS.length]();
        pair = Math.random() < 0.5 ? sc : [sc[1], sc[0]];
        guard++;
    } while (guard < 20 && Math.abs(finalOf(pair[0]) - finalOf(pair[1])) / Math.max(finalOf(pair[0]), finalOf(pair[1])) < 0.04);
    const people = [...PEOPLE].sort(() => Math.random() - 0.5).slice(0, 2);
    return pair.map((p, k) => ({ ...p, ...people[k] }));
}

function lesson(w, l) {
    const fw = finalOf(w), fl = finalOf(l);
    if (w.start < l.start && w.sip <= l.sip && w.lump <= l.lump) return `Starting ${l.start - w.start} years earlier beat a bigger monthly SIP. Time in the market is the strongest lever.`;
    if (w.rate > l.rate && w.sip < l.sip) return `A ${(w.rate - l.rate).toFixed(1)}% higher return beat investing ${inr(l.sip - w.sip, { decimals: 0 })} more every month. Small return gaps compound into big gaps.`;
    if (w.lump > 0 && w.sip === 0) return `One lump sum of ${inrShort(w.lump)} left alone for ${END_AGE - w.start} years outgrew a steady SIP. Money invested early has longest to grow.`;
    if (w.sip > 0 && l.sip === 0) return `Steady SIPs added up to more than the one-time lump sum. Regular investing wins when the lump sum is small.`;
    if (invested(w) < invested(l)) return `${w.name} put in ${inrShort(invested(l) - invested(w))} less yet ended ${inrShort(fw - fl)} ahead. Compounding rewarded the better mix of time and return.`;
    return `${w.name} invested more and kept it working longer, ending ${inrShort(fw - fl)} ahead.`;
}

function Person({ p, pick, state, onPick }) {
    return (
        <button type="button" disabled={!!pick} onClick={onPick}
            className={cx("text-left rounded-2xl border p-5 transition flex flex-col gap-4 bg-surface",
                !pick && "hover:border-accent/50 hover:shadow-card hover:-translate-y-0.5",
                state === "win" && "border-up/60 ring-4 ring-up/10", state === "lose" && "opacity-70", pick && state !== "win" && "border-line")}>
            <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-full grid place-items-center text-white font-semibold" style={{ background: p.color }}>{p.name.slice(0, 2).toUpperCase()}</span>
                <div>
                    <div className="font-semibold">{p.name}</div>
                    <div className="text-xs text-muted">Starts investing at {p.start}</div>
                </div>
                {state === "win" && <Pill kind="up" className="ml-auto">Gets more</Pill>}
            </div>
            <div className="grid grid-cols-2 gap-3">
                <div><Label>Monthly SIP</Label><div className="tnum font-medium mt-0.5">{p.sip ? inr(p.sip, { decimals: 0 }) : "—"}</div></div>
                <div><Label>Return / yr</Label><div className="tnum font-medium mt-0.5">{p.rate}%</div></div>
                <div><Label>Lump sum at start</Label><div className="tnum font-medium mt-0.5">{p.lump ? inr(p.lump, { decimals: 0 }) : "—"}</div></div>
                <div><Label>Years invested</Label><div className="tnum font-medium mt-0.5">{END_AGE - p.start}</div></div>
            </div>
            {pick ? (
                <div className="border-t border-line pt-3 flex justify-between text-sm tnum">
                    <span className="text-muted">At {END_AGE}</span><b className="font-semibold">{inr(finalOf(p), { decimals: 0 })}</b>
                </div>
            ) : (
                <div className="text-sm text-accent font-medium">{p.name} gets more →</div>
            )}
        </button>
    );
}

function Race({ a, b }) {
    const pa = useMemo(() => path(a), [a]), pb = useMemo(() => path(b), [b]);
    const minAge = Math.min(a.start, b.start);
    const [age, setAge] = useState(minAge);
    const raf = useRef(null);
    useEffect(() => {
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (reduce) { setAge(END_AGE); return; }
        const t0 = performance.now(), dur = 1800;
        const step = (t) => { const f = Math.min(1, (t - t0) / dur); setAge(minAge + (END_AGE - minAge) * f); if (f < 1) raf.current = requestAnimationFrame(step); };
        raf.current = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf.current);
    }, [a, b, minAge]);
    const W = 640, H = 210, L = 52, R = 70, T = 10, B = 24;
    const max = Math.max(pa.at(-1)[1], pb.at(-1)[1]) * 1.05;
    const sx = (x) => L + ((x - minAge) / (END_AGE - minAge)) * (W - L - R);
    const sy = (v) => T + (1 - v / max) * (H - T - B);
    const line = (pts) => pts.filter((p) => p[0] <= age).map((p, i) => `${i ? "L" : "M"}${sx(p[0])},${sy(p[1])}`).join(" ");
    const tip = (pts) => pts.filter((p) => p[0] <= age).at(-1);
    return (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Wealth from age ${minAge} to ${END_AGE}`}>
            {[0, 0.5, 1].map((f) => (
                <g key={f}><line x1={L} x2={W - R} y1={sy(f * max)} y2={sy(f * max)} stroke="rgb(var(--line))" strokeDasharray={f ? "3 4" : "0"} />
                    <text x={L - 8} y={sy(f * max) + 4} textAnchor="end" fontSize="11" fill="rgb(var(--muted))">{inrShort(f * max)}</text></g>
            ))}
            {[minAge, Math.round((minAge + END_AGE) / 2), END_AGE].map((x) => <text key={x} x={sx(x)} y={H - 6} textAnchor="middle" fontSize="11" fill="rgb(var(--muted))">Age {x}</text>)}
            {[[a, pa], [b, pb]].map(([p, pts]) => {
                const t = tip(pts);
                return (
                    <g key={p.name}>
                        <path d={line(pts)} fill="none" stroke={p.color} strokeWidth="2.4" strokeLinejoin="round" />
                        {t && <><circle cx={sx(t[0])} cy={sy(t[1])} r="4" fill={p.color} /><text x={sx(t[0]) + 8} y={sy(t[1]) + 4} fontSize="12" fontWeight="600" fill={p.color}>{p.name}</text></>}
                    </g>
                );
            })}
        </svg>
    );
}

export default function WhoGetsMore() {
    const [round, setRound] = useState(0);
    const [pair, setPair] = useState(() => makeRound(0));
    const [pick, setPick] = useState(null);
    const [score, setScore] = useState(0);
    const [done, setDone] = useState(false);
    const [earned, setEarned] = useState(0);

    const [a, b] = pair;
    const winner = finalOf(a) >= finalOf(b) ? a : b;
    const loser = winner === a ? b : a;

    const choose = (p) => { setPick(p.name); if (p.name === winner.name) setScore((s) => s + 1); };
    const next = () => {
        if (round + 1 >= ROUNDS) {
            const credits = score * 2;
            setEarned(credits); setDone(true);
            addCredits(credits, "whoGetsMore").catch(() => {});
            return;
        }
        setRound(round + 1); setPair(makeRound(round + 1)); setPick(null);
    };
    const restart = () => { setRound(0); setPair(makeRound(0)); setPick(null); setScore(0); setDone(false); setEarned(0); };

    if (done) {
        return (
            <GameShell title="Who Gets More">
                <ResultCard heading="You called it" big={`${score} / ${ROUNDS}`} credits={earned} onAgain={restart}
                    sub={score >= 4 ? "You have a feel for compounding." : "Compounding is counter-intuitive. Another round helps it click."}>
                    <div className="rounded-xl bg-soft p-4 text-sm text-ink/80 leading-relaxed">
                        <b className="text-accent font-medium">Rule of thumb:</b> time beats amount, and return beats effort. At 12% a year money doubles roughly every 6 years (72 ÷ 12), so the first rupees you invest end up doing most of the work.
                    </div>
                </ResultCard>
            </GameShell>
        );
    }

    return (
        <GameShell title="Who Gets More" subtitle={`Who will have more money at age ${END_AGE}?`}
            right={<div className="flex items-center gap-3 text-sm"><span className="text-muted">Round <b className="text-ink tnum">{round + 1}</b> / {ROUNDS}</span><Pill kind="blue">Score {score}</Pill></div>}>
            <Progress value={((round + (pick ? 1 : 0)) / ROUNDS) * 100} />
            <div className="grid md:grid-cols-2 gap-4">
                {pair.map((p) => (
                    <Person key={p.name} p={p} pick={pick} onPick={() => choose(p)}
                        state={!pick ? "idle" : p.name === winner.name ? "win" : "lose"} />
                ))}
            </div>
            {pick && (
                <Card className="p-5 animate-fadeUp">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className={cx("font-semibold", pick === winner.name ? "text-up" : "text-down")}>
                            {pick === winner.name ? "Correct!" : "Not this time."} {winner.name} ends {inrShort(finalOf(winner) - finalOf(loser))} ahead.
                        </div>
                        <div className="text-xs text-muted tnum">Invested {inrShort(invested(winner))} vs {inrShort(invested(loser))}</div>
                    </div>
                    <Race a={a} b={b} />
                    <div className="mt-3 rounded-xl bg-soft px-4 py-3 text-sm text-ink/80">{lesson(winner, loser)}</div>
                    <div className="flex justify-end mt-4"><Button onClick={next}>{round + 1 >= ROUNDS ? "See results" : "Next round →"}</Button></div>
                </Card>
            )}
        </GameShell>
    );
}
