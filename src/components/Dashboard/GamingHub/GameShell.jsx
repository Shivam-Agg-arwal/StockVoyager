// Shared frame for the mini-games: back link, title, credits, and a results screen.
import React from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { FiArrowLeft } from "react-icons/fi";
import { levelOf } from "../levels";
import { Page, Card, Pill, Button, Progress } from "../../ui";

export function GameShell({ title, subtitle, right, children }) {
    const navigate = useNavigate();
    const { user } = useSelector((s) => s.profile);
    const lv = levelOf(user?.credits ?? 10);
    return (
        <Page>
            <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => navigate("/dashboard/gamingHub")} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
                    <FiArrowLeft /> Games
                </button>
                <div className="ml-auto flex items-center gap-2">
                    <Pill kind="gold">{user?.credits ?? 10} credits</Pill>
                    <Pill kind="grey">Lv {lv.level} · {lv.name}</Pill>
                </div>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-[22px] md:text-[26px] font-medium tracking-[-0.025em]">{title}</h1>
                    {subtitle && <p className="text-sm text-muted mt-0.5">{subtitle}</p>}
                </div>
                {right}
            </div>
            {children}
        </Page>
    );
}

export function TimerRing({ seconds, total, size = 44 }) {
    const r = (size - 6) / 2, c = 2 * Math.PI * r;
    const frac = Math.max(0, seconds / total);
    const low = seconds <= 5;
    return (
        <div className="relative" style={{ width: size, height: size }} role="timer" aria-label={`${seconds} seconds left`}>
            <svg width={size} height={size}>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--soft))" strokeWidth="4" />
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={low ? "rgb(var(--down))" : "rgb(var(--accent))"} strokeWidth="4" strokeLinecap="round"
                    strokeDasharray={`${c * frac} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dasharray 1s linear" }} />
            </svg>
            <span className={`absolute inset-0 grid place-items-center tnum text-sm font-semibold ${low ? "text-down" : "text-ink"}`}>{seconds}</span>
        </div>
    );
}

export function ResultCard({ heading, big, sub, credits, children, onAgain, againLabel = "Play again" }) {
    const navigate = useNavigate();
    const { user } = useSelector((s) => s.profile);
    const lv = levelOf(user?.credits ?? 10);
    return (
        <Card className="p-6 md:p-8 max-w-[720px] w-full mx-auto animate-fadeUp">
            <div className="text-center">
                <div className="label">{heading}</div>
                <div className="tnum text-[44px] font-medium tracking-[-0.04em] mt-1">{big}</div>
                {sub && <div className="text-muted">{sub}</div>}
                {credits > 0 && (
                    <div className="inline-flex items-center gap-2 mt-4 rounded-full bg-goldsoft text-gold px-4 py-1.5 text-sm font-semibold">+{credits} credits earned</div>
                )}
                <div className="max-w-[320px] mx-auto mt-5">
                    <div className="flex justify-between text-xs text-muted mb-1.5"><span>Lv {lv.level} · {lv.name}</span><span className="tnum">{user?.credits ?? 10} credits</span></div>
                    <Progress value={lv.progress} barClass="bg-gradient-to-r from-[#f5c84c] to-[#e0a800]" />
                    {lv.next && <div className="text-xs text-muted mt-1.5">{lv.toNext} more to reach {lv.next.name}</div>}
                </div>
            </div>
            {children && <div className="mt-6">{children}</div>}
            <div className="flex flex-wrap justify-center gap-2 mt-6">
                <Button onClick={onAgain}>{againLabel}</Button>
                <Button kind="ghost" onClick={() => navigate("/dashboard/gamingHub")}>All games</Button>
            </div>
        </Card>
    );
}
