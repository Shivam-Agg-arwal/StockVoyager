// First-run welcome: four short screens, skippable. Shown once to new accounts.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { FiDollarSign, FiActivity, FiAward, FiFlag } from "react-icons/fi";
import { finishOnboarding } from "../../api/me";
import { Button, cx } from "../ui";
import AvatarPicker from "./AvatarPicker";

const STEPS = [
    { icon: <FiDollarSign />, title: (n) => `Welcome, ${n}. Here's ₹10,00,000.`, body: "It's virtual money for practice. Prices are live from NSE, so everything you do here works like the real market, without any risk." },
    { icon: <FiActivity />, title: () => "Trade like a real investor", body: "Buy stocks, ETFs and even IPOs. Orders after market hours fill at 9:15 AM. Real brokerage and taxes are on by default. Turn on Beginner mode in Settings to skip them." },
    { icon: <FiAward />, title: () => "Learn by playing", body: "The Game Zone has quizzes and maths games. Every game earns credits, and credits raise your level." },
    { icon: <FiFlag />, title: () => "Start with a mission", body: "Four starter missions on your dashboard give +5 credits each. A good first buy is a NIFTY 50 ETF: one unit spreads your money across 50 companies." },
];

export default function WelcomeTour() {
    const { user } = useSelector((s) => s.profile);
    const navigate = useNavigate();
    const [step, setStep] = useState(0);
    const [picking, setPicking] = useState(false);
    const [open, setOpen] = useState(() => !!user && !user.onboardedAt && !(user.transactions || []).length);
    const primary = useRef(null);

    useEffect(() => { if (open) primary.current?.focus(); }, [open, step]);
    useEffect(() => {
        if (!open) return undefined;
        const esc = (e) => e.key === "Escape" && !picking && close();
        document.addEventListener("keydown", esc);
        return () => document.removeEventListener("keydown", esc);
    }); // eslint-disable-line react-hooks/exhaustive-deps

    if (!open) return null;
    const close = (to) => { setOpen(false); finishOnboarding().catch(() => {}); if (to) navigate(to); };
    const s = STEPS[step];
    const last = step === STEPS.length - 1;

    return createPortal(
        <div className="fixed inset-0 z-[1000] grid place-items-center p-4 bg-[#0a1628]/45 backdrop-blur-sm animate-fadeUp">
            <div role="dialog" aria-modal="true" aria-labelledby="tour-title" className="w-full max-w-[440px] rounded-2xl border border-line bg-surface shadow-pop overflow-hidden">
                <div className="bg-[radial-gradient(120%_140%_at_0%_0%,#2a8bff_0%,#006BED_45%,#0052c2_100%)] px-6 pt-7 pb-6 text-white">
                    <div className="w-12 h-12 rounded-2xl bg-white/15 grid place-items-center text-2xl">{s.icon}</div>
                    <div className="text-[11px] tracking-[0.14em] uppercase text-white/70 font-medium mt-4">Step {step + 1} of {STEPS.length}</div>
                    <h2 id="tour-title" className="text-[21px] font-semibold tracking-[-0.02em] leading-tight mt-1">{s.title(user.firstName)}</h2>
                </div>
                <div className="p-6">
                    <p className="text-[15px] text-muted leading-relaxed min-h-[96px]">{s.body}</p>
                    {step === 0 && (
                        <button type="button" onClick={() => setPicking(true)} className="mt-1 flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 w-full text-left hover:border-accent/40 hover:bg-soft/30">
                            <img src={user.image} alt="" width={36} height={36} className="w-9 h-9 rounded-full bg-soft" />
                            <span className="text-sm"><b className="font-medium">Pick an avatar</b><span className="block text-xs text-muted">Shown in the top bar and on leaderboards</span></span>
                        </button>
                    )}
                    <div className="flex items-center gap-1.5 mt-4" aria-hidden="true">
                        {STEPS.map((_, i) => <span key={i} className={cx("h-1.5 rounded-full transition-all", i === step ? "w-6 bg-accent" : "w-1.5 bg-line")} />)}
                    </div>
                    <div className="flex items-center gap-2 mt-5">
                        <Button kind="quiet" onClick={() => close()}>Skip</Button>
                        <span className="flex-1" />
                        {step > 0 && <Button kind="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
                        {last
                            ? <Button ref={primary} kind="primary" onClick={() => close("/dashboard/tradeCenter?tab=etfs")}>Start trading</Button>
                            : <Button ref={primary} kind="primary" onClick={() => setStep(step + 1)}>Next</Button>}
                    </div>
                </div>
            </div>
            {picking && <AvatarPicker current={user.image} onClose={() => setPicking(false)} />}
        </div>,
        document.body
    );
}
