// The Game Zone: a dark, separate arena for games, with a short cinematic entry.
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { FiArrowLeft } from "react-icons/fi";
import { levelOf } from "../levels";
import "./gamezone.css";

/** Vee: the one guide character used across games (SM6). */
export function Mascot({ size = 72, mood = "happy", className = "" }) {
    const mouth = mood === "sad" ? "M26 47 Q36 41 46 47" : mood === "wow" ? "M31 45 Q36 51 41 45 Q36 49 31 45" : "M26 44 Q36 52 46 44";
    return (
        <svg width={size} height={size} viewBox="0 0 72 72" className={className} aria-hidden="true">
            <defs>
                <linearGradient id="vee-b" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#3ea2ff" /><stop offset="1" stopColor="#0057d9" /></linearGradient>
            </defs>
            <line x1="36" y1="4" x2="36" y2="12" stroke="#7cc4ff" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="36" cy="4" r="3" fill="#22e3a5" className="gz-blink" />
            <path d="M36 10 L62 24 V50 L36 64 L10 50 V24 Z" fill="url(#vee-b)" stroke="#9ad4ff" strokeWidth="1.5" />
            <rect x="18" y="26" width="36" height="16" rx="8" fill="#061226" />
            <circle cx="28" cy="34" r="3.6" fill="#22e3a5" className="gz-blink" />
            <circle cx="44" cy="34" r="3.6" fill="#22e3a5" className="gz-blink" />
            <path d={mouth} fill="none" stroke="#e8f4ff" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
    );
}

/** Cinematic entry: grid floor, scan line, logo, "Entering game zone", title, loading bar. */
export function ZoneIntro({ title, tagline, onDone }) {
    const [phase, setPhase] = useState(0);
    useEffect(() => {
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const steps = reduce ? [0, 50, 300, 600] : [0, 700, 1500, 3100];
        const ids = steps.map((t, i) => setTimeout(() => (i < 3 ? setPhase(i + 1) : onDone()), t));
        const skip = (e) => (e.key === "Escape" || e.key === "Enter" || e.key === " ") && onDone();
        document.addEventListener("keydown", skip);
        return () => { ids.forEach(clearTimeout); document.removeEventListener("keydown", skip); };
    }, [onDone]);
    return (
        <div className="gz-intro" role="dialog" aria-label={`Entering ${title}`} onClick={onDone}>
            <div className="gz-floor" />
            <div className="gz-scan" />
            <div className="gz-intro-center">
                <div className={`gz-step ${phase >= 1 ? "in" : ""}`}><Mascot size={92} mood="wow" /></div>
                <div className={`gz-kicker ${phase >= 1 ? "in" : ""}`}>StockVoyager · Game Zone</div>
                <div className={`gz-title ${phase >= 2 ? "in" : ""}`}>{title}</div>
                <div className={`gz-tag ${phase >= 2 ? "in" : ""}`}>{tagline}</div>
                <div className={`gz-load ${phase >= 2 ? "in" : ""}`}><i /></div>
            </div>
            <button type="button" className="gz-skip" onClick={(e) => { e.stopPropagation(); onDone(); }}>Skip ⏎</button>
        </div>
    );
}

/** Arena frame: dark backdrop, HUD bar, back to Games. */
export function ZoneFrame({ title, hud, children }) {
    const navigate = useNavigate();
    const { user } = useSelector((s) => s.profile);
    const lv = levelOf(user?.credits ?? 10);
    return (
        <div className="gz-arena">
            <div className="gz-floor gz-floor--dim" />
            <div className="relative z-10 mx-auto w-full max-w-[1080px] px-4 md:px-8 py-6 md:py-8 flex flex-col gap-6">
                <div className="flex flex-wrap items-center gap-3">
                    <button type="button" onClick={() => navigate("/dashboard/gamingHub")} className="gz-chip hover:text-white"><FiArrowLeft /> Exit zone</button>
                    <div className="gz-brand">GAME ZONE</div>
                    <div className="ml-auto flex items-center gap-2">
                        <span className="gz-chip gz-chip--gold">{user?.credits ?? 10} credits</span>
                        <span className="gz-chip">Lv {lv.level} · {lv.name}</span>
                    </div>
                </div>
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <h1 className="gz-h1">{title}</h1>
                    {hud}
                </div>
                {children}
            </div>
        </div>
    );
}
