// Speedy Math (SM1–SM6) in the Game Zone: estimate where an investment ends up, against the clock.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { addCredits } from "../../../../../api/me";
import { ZoneIntro, ZoneFrame, Mascot } from "../../GameZone";
import { inr, inrShort } from "../../../../../utils/format";

const ROUNDS = 10;
const SECONDS = 10;
const LEVELS = {
    Easy: { spread: [0.35, 0.6], kinds: ["sip"], hint: "SIP only · options far apart" },
    Medium: { spread: [0.16, 0.3], kinds: ["sip", "lump"], hint: "SIP or lump sum · closer options" },
    Hard: { spread: [0.06, 0.13], kinds: ["sip", "lump", "step"], hint: "Adds step-up SIPs · options within ~10%" },
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);

function makeQuestion(level) {
    const L = LEVELS[level];
    const kind = pick(L.kinds);
    const years = pick([5, 7, 8, 10, 12, 15, 17, 20, 25, 30]);
    const rate = pick([8, 9, 10, 11, 12, 12.5, 13, 14, 15]);
    let amount, invested = 0, value = 0, step = 0;
    if (kind === "lump") {
        amount = pick([25000, 50000, 100000, 200000, 500000]);
        invested = amount;
        value = amount * Math.pow(1 + rate / 100, years);
    } else {
        amount = pick([1000, 2000, 2500, 5000, 7500, 10000, 15000]);
        step = kind === "step" ? pick([5, 10, 15]) : 0;
        const i = rate / 1200;
        let m = amount;
        for (let y = 0; y < years; y++) {
            for (let k = 0; k < 12; k++) { value = (value + m) * (1 + i); invested += m; }
            m *= 1 + step / 100;
        }
    }
    const [a, b] = L.spread;
    const wrong = new Set();
    while (wrong.size < 2) {
        const d = rnd(a, b) * (Math.random() < 0.5 ? -1 : 1);
        const w = Math.round((value * (1 + d)) / 100) * 100;
        if ([...wrong].every((x) => Math.abs(x - w) / value > a * 0.8)) wrong.add(w);
    }
    const options = [...wrong, Math.round(value / 100) * 100].sort(() => Math.random() - 0.5);
    return { kind, years, rate, amount, step, invested, value: Math.round(value / 100) * 100, options };
}

function TimerRing({ left }) {
    const r = 22, c = 2 * Math.PI * r, frac = Math.max(0, left / SECONDS), low = left <= 3;
    return (
        <div className="relative w-[56px] h-[56px]" role="timer" aria-label={`${left} seconds left`}>
            <svg width="56" height="56">
                <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="4" />
                <circle cx="28" cy="28" r={r} fill="none" stroke={low ? "#ff5d6c" : "#2fe0ff"} strokeWidth="4" strokeLinecap="round"
                    strokeDasharray={`${c * frac} ${c}`} transform="rotate(-90 28 28)" style={{ transition: "stroke-dasharray 1s linear", filter: `drop-shadow(0 0 6px ${low ? "#ff5d6c" : "#2fe0ff"})` }} />
            </svg>
            <span className="absolute inset-0 grid place-items-center gz-num font-semibold" style={{ color: low ? "#ff5d6c" : "#e8f1ff" }}>{left}</span>
        </div>
    );
}

const describe = (q) => q.kind === "lump" ? `${inr(q.amount, { decimals: 0 })} invested once` : `${inr(q.amount, { decimals: 0 })} every month${q.step ? `, raised ${q.step}% each year` : ""}`;

export default function SpeedyMath() {
    const [intro, setIntro] = useState(true);
    const [stage, setStage] = useState("menu"); // menu | play | done
    const [level, setLevel] = useState("Medium");
    const [q, setQ] = useState(null);
    const [round, setRound] = useState(0);
    const [left, setLeft] = useState(SECONDS);
    const [picked, setPicked] = useState(null);
    const [stats, setStats] = useState({ score: 0, correct: 0, streak: 0, best: 0 });
    const [earned, setEarned] = useState(0);
    const timer = useRef(null);
    const endIntro = useCallback(() => setIntro(false), []);

    const start = () => {
        setStats({ score: 0, correct: 0, streak: 0, best: 0 });
        setRound(0); setQ(makeQuestion(level)); setPicked(null); setStage("play");
    };

    useEffect(() => {
        if (stage !== "play" || picked != null || intro) return;
        setLeft(SECONDS);
        timer.current = setInterval(() => setLeft((s) => s - 1), 1000);
        return () => clearInterval(timer.current);
    }, [stage, round, picked, intro]);
    useEffect(() => { if (stage === "play" && left <= 0 && picked == null) choose(-1); }, [left]); // eslint-disable-line
    useEffect(() => {
        const key = (e) => {
            if (stage !== "play" || intro || !q) return;
            if (picked == null && ["1", "2", "3"].includes(e.key)) choose(q.options[Number(e.key) - 1]);
        };
        document.addEventListener("keydown", key);
        return () => document.removeEventListener("keydown", key);
    }); // eslint-disable-line

    const choose = (opt) => {
        if (picked != null) return;
        clearInterval(timer.current);
        setPicked(opt);
        const ok = opt === q.value;
        setStats((s) => {
            const streak = ok ? s.streak + 1 : 0;
            return { score: s.score + (ok ? 100 + Math.max(0, left) * 15 + (streak >= 3 ? 50 : 0) : 0), correct: s.correct + (ok ? 1 : 0), streak, best: Math.max(s.best, streak) };
        });
    };

    const next = () => {
        if (round + 1 >= ROUNDS) {
            const credits = Math.min(10, stats.correct);
            setEarned(credits);
            try {
                const k = `sv_sm_best_${level}`;
                if (stats.score > (Number(localStorage.getItem(k)) || 0)) localStorage.setItem(k, String(stats.score));
            } catch (e) { /* ignore */ }
            addCredits(credits, "speedyMath").catch(() => {});
            setStage("done");
            return;
        }
        setRound(round + 1); setQ(makeQuestion(level)); setPicked(null);
    };

    let best = 0;
    try { best = Number(localStorage.getItem(`sv_sm_best_${level}`)) || 0; } catch (e) { /* ignore */ }

    const hud = stage === "play" && (
        <div className="flex items-center gap-5">
            <div><div className="gz-label">Round</div><div className="gz-num text-lg font-semibold">{round + 1}<span className="text-[#8ea6c8] font-normal"> / {ROUNDS}</span></div></div>
            <div><div className="gz-label">Score</div><div className="gz-num text-lg font-semibold">{stats.score}</div></div>
            <div><div className="gz-label">Streak</div><div className="gz-num text-lg font-semibold">{stats.streak >= 2 ? "🔥 " : ""}{stats.streak}</div></div>
            <TimerRing left={picked != null ? Math.max(0, left) : left} />
        </div>
    );

    return (
        <>
            {intro && <ZoneIntro title="Speedy Math" tagline="Ten rounds. Ten seconds each. Guess where the money ends up." onDone={endIntro} />}
            <ZoneFrame title="Speedy Math" hud={hud}>
                {stage === "menu" && (
                    <div className="gz-panel p-6 md:p-10 grid md:grid-cols-[1fr_auto] gap-8 items-center gz-pop">
                        <div className="flex flex-col gap-5">
                            <div className="flex items-start gap-4">
                                <Mascot size={64} />
                                <div className="gz-bubble">I'm Vee. I'll show you an investment; you pick what it grows to. Faster answers score more, and three in a row gives a streak bonus.</div>
                            </div>
                            <div>
                                <div className="gz-label mb-2">Difficulty</div>
                                <div className="gz-seg" role="tablist">
                                    {Object.keys(LEVELS).map((l) => <button key={l} type="button" role="tab" aria-selected={level === l} onClick={() => setLevel(l)}>{l}</button>)}
                                </div>
                                <div className="text-sm text-[#8ea6c8] mt-2">{LEVELS[level].hint}</div>
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                                <button type="button" className="gz-btn" onClick={start}>Start game ▸</button>
                                {best > 0 && <span className="gz-chip">Best on {level}: <b className="gz-num text-white">{best}</b></span>}
                            </div>
                        </div>
                        <ul className="text-sm text-[#8ea6c8] space-y-2 md:border-l md:border-[rgba(120,170,255,.16)] md:pl-8">
                            <li>⏱ {SECONDS} seconds per round</li>
                            <li>◎ {ROUNDS} rounds</li>
                            <li>⚡ Up to 250 points a round</li>
                            <li>★ 1 credit per correct answer</li>
                        </ul>
                    </div>
                )}

                {stage === "play" && q && (
                    <div className="flex flex-col gap-5">
                        <div className="gz-bar"><i style={{ width: `${((round + (picked != null ? 1 : 0)) / ROUNDS) * 100}%` }} /></div>
                        <div className="gz-panel p-6 md:p-8 gz-pop" key={round}>
                            <div className="gz-label">Where does this end up?</div>
                            <div className="grid grid-cols-3 gap-4 mt-4">
                                <div><div className="gz-label">{q.kind === "lump" ? "Lump sum" : "Monthly SIP"}</div><div className="gz-num text-[22px] md:text-[28px] font-semibold mt-1">{inr(q.amount, { decimals: 0 })}</div>{q.step > 0 && <div className="text-xs text-[#2fe0ff] mt-0.5">+{q.step}% every year</div>}</div>
                                <div><div className="gz-label">Return</div><div className="gz-num text-[22px] md:text-[28px] font-semibold mt-1">{q.rate}%<span className="text-sm text-[#8ea6c8] font-normal"> / yr</span></div></div>
                                <div><div className="gz-label">Time</div><div className="gz-num text-[22px] md:text-[28px] font-semibold mt-1">{q.years}<span className="text-sm text-[#8ea6c8] font-normal"> years</span></div></div>
                            </div>
                            <div className="grid sm:grid-cols-3 gap-3 mt-7">
                                {q.options.map((o, i) => {
                                    const cls = picked == null ? "" : o === q.value ? "ok" : o === picked ? "bad" : "dim";
                                    return (
                                        <button key={o} type="button" disabled={picked != null} onClick={() => choose(o)} className={`gz-opt ${cls}`}>
                                            <span className="absolute left-3 top-2 text-[10px] text-[#8ea6c8] font-mono">{i + 1}</span>
                                            {inr(o, { decimals: 0 })}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        {picked != null && (
                            <div className="gz-panel p-5 md:p-6 flex flex-col md:flex-row gap-5 md:items-center gz-pop">
                                <Mascot size={56} mood={picked === q.value ? "happy" : "sad"} />
                                <div className="flex-1">
                                    <div className="font-semibold" style={{ color: picked === q.value ? "#22e3a5" : "#ff5d6c" }}>
                                        {picked === q.value ? (stats.streak >= 3 ? `Correct! ${stats.streak} in a row 🔥` : "Correct!") : picked === -1 ? `Time's up. It grows to ${inr(q.value, { decimals: 0 })}.` : `Not quite. It grows to ${inr(q.value, { decimals: 0 })}.`}
                                    </div>
                                    <div className="text-sm text-[#b8cbe6] mt-1">
                                        {describe(q)} for {q.years} years means you put in <b className="text-white gz-num">{inrShort(q.invested)}</b>; compounding at {q.rate}% adds <b className="text-[#22e3a5] gz-num">{inrShort(q.value - q.invested)}</b>.
                                        {" "}Quick check: at {q.rate}% money doubles about every {(72 / q.rate).toFixed(1)} years (rule of 72).
                                    </div>
                                    <div className="gz-bar mt-3" aria-hidden="true"><i style={{ width: `${(q.invested / q.value) * 100}%`, background: "#3ea2ff" }} /></div>
                                    <div className="flex justify-between text-[11px] text-[#8ea6c8] mt-1"><span>Your money {Math.round((q.invested / q.value) * 100)}%</span><span>Growth {100 - Math.round((q.invested / q.value) * 100)}%</span></div>
                                </div>
                                <button type="button" className="gz-btn self-end md:self-center" onClick={next} autoFocus>{round + 1 >= ROUNDS ? "See results" : "Next ▸"}</button>
                            </div>
                        )}
                    </div>
                )}

                {stage === "done" && (
                    <div className="gz-panel p-8 md:p-10 text-center max-w-[640px] w-full mx-auto gz-pop">
                        <Mascot size={84} mood={stats.correct >= 6 ? "wow" : "happy"} className="mx-auto" />
                        <div className="gz-label mt-4">Final score · {level}</div>
                        <div className="gz-num text-[56px] font-semibold tracking-[-0.04em] leading-none mt-2" style={{ textShadow: "0 0 30px rgba(62,162,255,.6)" }}>{stats.score}</div>
                        {stats.score >= best && stats.score > 0 && <div className="text-[#ffcf5a] text-sm mt-2">New best on {level}!</div>}
                        <div className="grid grid-cols-3 gap-3 mt-6">
                            <div className="gz-panel p-3"><div className="gz-label">Correct</div><div className="gz-num text-xl font-semibold">{stats.correct}/{ROUNDS}</div></div>
                            <div className="gz-panel p-3"><div className="gz-label">Best streak</div><div className="gz-num text-xl font-semibold">{stats.best}</div></div>
                            <div className="gz-panel p-3"><div className="gz-label">Credits</div><div className="gz-num text-xl font-semibold text-[#ffcf5a]">+{earned}</div></div>
                        </div>
                        <div className="flex flex-wrap justify-center gap-3 mt-8">
                            <button type="button" className="gz-btn" onClick={start}>Play again</button>
                            <button type="button" className="gz-btn gz-btn--ghost" onClick={() => setStage("menu")}>Change difficulty</button>
                        </div>
                    </div>
                )}
            </ZoneFrame>
        </>
    );
}
