// Gaming Hub (GH1–GH6) as the Game Zone lobby: slim video banner, level + XP, streak,
// daily challenge, game cards with our own art, weekly leaderboard, badges.
import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { getHub, claimChallenge } from "../../../api/me";
import { levelOf, LEVELS } from "../levels";
import { ZoneIntro, Mascot } from "./GameZone";
import "./gamezone.css";

const VIDEO = "https://res.cloudinary.com/du41brgak/video/upload/v1719473394/Gamer_StockVoyager/ljatsojujyzhq7m1ota0.mp4";

/* Cover art drawn in code (no third-party characters) */
const Cover = {
    speedyMath: () => (
        <svg viewBox="0 0 200 110" className="w-full h-full"><defs><linearGradient id="c1" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#0b3ea8" /><stop offset="1" stopColor="#0096ff" /></linearGradient></defs>
            <rect width="200" height="110" fill="url(#c1)" /><path d="M0 92 L40 80 L70 84 L100 60 L130 66 L160 38 L200 30" fill="none" stroke="#7fe3ff" strokeWidth="3" />
            <text x="16" y="46" fontSize="34" fontWeight="700" fill="#fff" fontFamily="Geist">∑ 12%</text><circle cx="168" cy="26" r="12" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="50 80" /></svg>
    ),
    quiz: () => (
        <svg viewBox="0 0 200 110" className="w-full h-full"><defs><linearGradient id="c2" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#0d6b55" /><stop offset="1" stopColor="#22e3a5" /></linearGradient></defs>
            <rect width="200" height="110" fill="url(#c2)" />{[0, 1, 2].map((i) => <rect key={i} x="86" y={18 + i * 26} width="96" height="18" rx="9" fill={i === 1 ? "#fff" : "rgba(255,255,255,.25)"} />)}
            <text x="18" y="76" fontSize="60" fontWeight="700" fill="#fff" fontFamily="Geist">?</text></svg>
    ),
    whoGetsMore: () => (
        <svg viewBox="0 0 200 110" className="w-full h-full"><defs><linearGradient id="c3" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#3a1f8f" /><stop offset="1" stopColor="#7a5af8" /></linearGradient></defs>
            <rect width="200" height="110" fill="url(#c3)" /><path d="M10 100 C80 98 130 80 190 18" fill="none" stroke="#ffcf5a" strokeWidth="3" /><path d="M10 100 C90 99 140 90 190 52" fill="none" stroke="#7fe3ff" strokeWidth="3" />
            <text x="16" y="38" fontSize="22" fontWeight="700" fill="#fff" fontFamily="Geist">A vs B</text></svg>
    ),
    wordSearch: () => (
        <svg viewBox="0 0 200 110" className="w-full h-full"><defs><linearGradient id="c4" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#063a6b" /><stop offset="1" stopColor="#2f7dff" /></linearGradient></defs>
            <rect width="200" height="110" fill="url(#c4)" />
            {"BONDSTOCKIPO".split("").map((ch, i) => <g key={i}><rect x={14 + (i % 6) * 30} y={14 + Math.floor(i / 6) * 42} width="24" height="30" rx="6" fill={i < 5 ? "#ffcf5a" : "rgba(255,255,255,.18)"} /><text x={26 + (i % 6) * 30} y={35 + Math.floor(i / 6) * 42} fontSize="15" fontWeight="700" textAnchor="middle" fill={i < 5 ? "#3a2a00" : "#fff"} fontFamily="Geist">{ch}</text></g>)}</svg>
    ),
};

const GAMES = [
    { id: "speedyMath", title: "Speedy Math", blurb: "Guess where an investment ends up, against the clock.", level: "3 levels", reward: "up to 10", path: "/dashboard/gamingHub/speedyMath", time: "~2 min" },
    { id: "quiz", title: "Financial Quiz", blurb: "Ten questions on markets, investing and money.", level: "Medium", reward: "up to 10", path: "/dashboard/gamingHub/financialQuiz", time: "~4 min" },
    { id: "whoGetsMore", title: "Who Gets More", blurb: "Two investors, one winner at 60. See compounding in action.", level: "Easy", reward: "up to 10", path: "/dashboard/gamingHub/whoGetsMore", time: "~3 min" },
    { id: "wordSearch", title: "Word Search", blurb: "Find market terms and learn what each one means.", level: "3 levels", reward: "2–5", path: "/dashboard/gamingHub/wordSearch", time: "~3 min" },
];

function badgesFor(user, hub) {
    const ach = user.achievements || [];
    const sectors = new Set((user.portfolio || []).map((p) => p.stockSymbol)).size;
    return [
        { id: "trade", name: "First trade", hint: "Buy any stock", got: (user.transactions || []).length > 0, icon: "📈" },
        { id: "quizwhiz", name: "Quiz whiz", hint: "Score 8+ in the quiz", got: (hub?.best?.quiz || 0) >= 8, icon: "🎓" },
        { id: "speed", name: "Speedster", hint: "8+ right in Speedy Math", got: (hub?.best?.speedyMath || 0) >= 8, icon: "⚡" },
        { id: "allgames", name: "All-rounder", hint: "Play all four games", got: ["quiz", "speedyMath", "whoGetsMore", "wordSearch"].every((g) => ach.includes(g)), icon: "🎮" },
        { id: "streak3", name: "On fire", hint: "3-day streak", got: (hub?.streak || 0) >= 3, icon: "🔥" },
        { id: "streak7", name: "Week warrior", hint: "7-day streak", got: (hub?.streak || 0) >= 7, icon: "🏆" },
        { id: "diverse", name: "Diversified", hint: "Hold 5+ stocks", got: sectors >= 5, icon: "🧺" },
        { id: "trader", name: "Trader rank", hint: `Reach ${LEVELS[2].min} credits`, got: (user.credits || 0) >= LEVELS[2].min, icon: "🎖️" },
    ];
}

export default function GamingHub() {
    const navigate = useNavigate();
    const { user } = useSelector((s) => s.profile);
    const [intro, setIntro] = useState(() => { try { return !sessionStorage.getItem("sv_zone_intro"); } catch (e) { return true; } });
    const [hub, setHub] = useState(null);
    const endIntro = useCallback(() => { setIntro(false); try { sessionStorage.setItem("sv_zone_intro", "1"); } catch (e) { /* ignore */ } }, []);
    const load = useCallback(() => getHub().then(setHub).catch(() => setHub({})), []);
    useEffect(() => { load(); }, [load, user?.credits]);

    const lv = levelOf(user?.credits ?? 10);
    const ch = hub?.challenge;
    const played = new Set(user?.achievements || []);
    const badges = user ? badgesFor(user, hub) : [];

    return (
        <>
            {intro && <ZoneIntro title="Game Zone" tagline="Learn by playing. Earn credits, climb levels, keep your streak." onDone={endIntro} />}
            <div className="gz-arena">
                <div className="gz-floor gz-floor--dim" />
                <div className="relative z-10 mx-auto w-full max-w-[1120px] px-4 md:px-8 py-6 md:py-8 flex flex-col gap-6">
                    {/* GH1 slim banner (keeps the original video) + GH3 level */}
                    <section className="relative overflow-hidden rounded-[22px] border border-[rgba(120,170,255,.2)] min-h-[200px]">
                        <video className="absolute inset-0 w-full h-full object-cover opacity-45" src={VIDEO} autoPlay muted loop playsInline aria-hidden="true" />
                        <div className="absolute inset-0 bg-gradient-to-r from-[#050913] via-[#050913cc] to-transparent" />
                        <div className="relative p-6 md:p-8 flex flex-wrap items-center gap-6">
                            <Mascot size={78} mood="happy" />
                            <div className="min-w-0 flex-1">
                                <div className="gz-brand">GAME ZONE</div>
                                <h1 className="gz-h1 mt-2">Play, learn, level up</h1>
                                <div className="flex flex-wrap items-center gap-2 mt-3">
                                    <span className="gz-chip gz-chip--gold">{user?.credits ?? 10} credits</span>
                                    <span className="gz-chip">Lv {lv.level} · {lv.name}</span>
                                    <span className="gz-chip" title="Days in a row you've earned credits">{(hub?.streak || 0) > 0 ? "🔥" : "○"} {hub?.streak || 0}-day streak</span>
                                </div>
                            </div>
                            <div className="w-full md:w-[280px]">
                                <div className="flex justify-between text-xs text-[#8ea6c8] mb-1.5"><span>XP to {lv.next ? lv.next.name : "max"}</span><span className="gz-num">{lv.next ? `${lv.toNext} left` : "Top level"}</span></div>
                                <div className="gz-bar"><i style={{ width: `${lv.progress}%`, background: "linear-gradient(90deg,#ffcf5a,#ff9f43)", boxShadow: "0 0 12px #ffcf5a" }} /></div>
                                <div className="flex justify-between text-[10px] text-[#8ea6c8] mt-2">{LEVELS.map((l, i) => <span key={l.name} className={i + 1 <= lv.level ? "text-white" : ""}>{l.name}</span>)}</div>
                            </div>
                        </div>
                    </section>

                    {/* GH4 daily challenge */}
                    {ch && (
                        <section className="gz-panel p-5 md:p-6 flex flex-wrap items-center gap-4">
                            <div className="w-12 h-12 rounded-2xl grid place-items-center text-2xl" style={{ background: "rgba(255,207,90,.12)", border: "1px solid rgba(255,207,90,.3)" }}>🎯</div>
                            <div className="flex-1 min-w-[200px]">
                                <div className="gz-label">Daily challenge · resets at midnight</div>
                                <div className="text-lg font-semibold mt-0.5">{ch.title}</div>
                                <div className="text-sm text-[#8ea6c8]">Bonus +{ch.bonus} credits. {hub.playedToday ? "Your streak is safe today." : "Play any game today to keep your streak."}</div>
                            </div>
                            {ch.claimed ? <span className="gz-chip" style={{ color: "#22e3a5", borderColor: "rgba(34,227,165,.35)" }}>✓ Bonus claimed</span>
                                : ch.done ? <button type="button" className="gz-btn" onClick={() => claimChallenge().then(load).catch(() => {})}>Claim +{ch.bonus}</button>
                                    : <button type="button" className="gz-btn" onClick={() => navigate(ch.path)}>Play now ▸</button>}
                        </section>
                    )}

                    {/* GH1 + GH2 game cards */}
                    <section>
                        <div className="flex items-end justify-between mb-3"><h2 className="text-xl font-semibold">Games</h2><span className="text-sm text-[#8ea6c8]">Credits count toward your level</span></div>
                        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            {GAMES.map((g) => {
                                const C = Cover[g.id];
                                return (
                                    <button key={g.id} type="button" onClick={() => navigate(g.path)}
                                        className="group text-left gz-panel overflow-hidden flex flex-col transition hover:-translate-y-1 hover:border-[rgba(62,162,255,.6)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2fe0ff]">
                                        <div className="h-[118px] overflow-hidden"><div className="w-full h-full transition-transform duration-500 group-hover:scale-105"><C /></div></div>
                                        <div className="p-4 flex flex-col gap-2 flex-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-semibold">{g.title}</span>
                                                {played.has(g.id) && <span className="text-[10px] text-[#22e3a5] border border-[rgba(34,227,165,.35)] rounded-full px-2 py-0.5">Played</span>}
                                            </div>
                                            <p className="text-[13px] text-[#9fb4d3] leading-snug flex-1">{g.blurb}</p>
                                            <div className="flex items-center gap-1.5 text-[11px] mt-1">
                                                <span className="gz-chip !h-6 !px-2">{g.level}</span>
                                                <span className="gz-chip !h-6 !px-2">{g.time}</span>
                                                <span className="gz-chip gz-chip--gold !h-6 !px-2 ml-auto">+{g.reward}</span>
                                            </div>
                                            {hub?.best?.[g.id] != null && <div className="text-[11px] text-[#8ea6c8]">Best: {hub.best[g.id]} credits in one round</div>}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.2fr]">
                        {/* GH5 leaderboard */}
                        <section className="gz-panel p-5 md:p-6">
                            <div className="flex items-end justify-between mb-3"><h2 className="text-lg font-semibold">This week's leaderboard</h2><span className="text-xs text-[#8ea6c8]">credits, last 7 days</span></div>
                            {!hub ? <div className="text-sm text-[#8ea6c8]">Loading…</div> : (hub.leaderboard || []).length === 0 ? (
                                <p className="text-sm text-[#8ea6c8]">No one has earned credits this week yet. Play a game to take the top spot.</p>
                            ) : (
                                <ol className="flex flex-col gap-1.5">
                                    {hub.leaderboard.map((r) => (
                                        <li key={r.rank} className="flex items-center gap-3 rounded-xl px-3 py-2" style={r.me ? { background: "rgba(62,162,255,.15)", border: "1px solid rgba(62,162,255,.35)" } : { background: "rgba(255,255,255,.03)" }}>
                                            <span className="w-6 text-center gz-num font-semibold" style={{ color: ["#ffcf5a", "#cfd8e6", "#e0a070"][r.rank - 1] || "#8ea6c8" }}>{r.rank}</span>
                                            {r.avatar
                                                ? <img src={r.avatar} alt="" width={28} height={28} className="w-7 h-7 rounded-full bg-white/10 shrink-0" />
                                                : <span className="w-7 h-7 rounded-full bg-white/10 grid place-items-center text-[11px] font-semibold shrink-0">{(r.name || "?").charAt(0)}</span>}
                                            <span className="flex-1 truncate">{r.me ? "You" : r.name}</span>
                                            <span className="gz-num font-semibold">{r.week}</span>
                                        </li>
                                    ))}
                                    {hub.me && !hub.leaderboard.some((r) => r.me) && (
                                        <li className="flex items-center gap-3 rounded-xl px-3 py-2 mt-1" style={{ background: "rgba(62,162,255,.15)" }}>
                                            <span className="w-6 text-center gz-num">{hub.me.rank || "–"}</span><span className="flex-1">You</span><span className="gz-num font-semibold">{hub.me.week}</span>
                                        </li>
                                    )}
                                </ol>
                            )}
                        </section>

                        {/* GH6 badges */}
                        <section className="gz-panel p-5 md:p-6">
                            <div className="flex items-end justify-between mb-3"><h2 className="text-lg font-semibold">Badges</h2><span className="text-xs text-[#8ea6c8] gz-num">{badges.filter((b) => b.got).length} / {badges.length} earned</span></div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {badges.map((b) => (
                                    <div key={b.id} title={b.hint} className="rounded-2xl p-3 text-center transition"
                                        style={b.got ? { background: "rgba(255,207,90,.1)", border: "1px solid rgba(255,207,90,.35)" } : { background: "rgba(255,255,255,.03)", border: "1px dashed rgba(120,170,255,.2)" }}>
                                        <div className="text-2xl" style={b.got ? {} : { filter: "grayscale(1)", opacity: 0.35 }}>{b.icon}</div>
                                        <div className={`text-xs font-semibold mt-1.5 ${b.got ? "text-white" : "text-[#8ea6c8]"}`}>{b.name}</div>
                                        <div className="text-[10px] text-[#8ea6c8] mt-0.5 leading-tight">{b.got ? "Earned" : b.hint}</div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        </>
    );
}
