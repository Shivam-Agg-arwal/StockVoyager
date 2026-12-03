// Shared pieces for Sign up / Login / OTP / Reset (A1–A6).
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import axios from "axios";
import toast from "react-hot-toast";
import { FiEye, FiEyeOff } from "react-icons/fi";
import logo from "../../assets/logo/StockVoyageNavbar.jpg";
import { useMarket, fetchIndexHistory } from "../../api/market";
import { authenticationEndpoints } from "../../api/api";
import { setToken } from "../slices/authSlice";
import { setUser } from "../slices/profileSlice";
import { Sparkline, Button, cx } from "../ui";
import { pct } from "../../utils/format";

export function usePageTitle(t) {
    useEffect(() => { document.title = t ? `${t} · StockVoyager` : "StockVoyager"; return () => { document.title = "StockVoyager"; }; }, [t]);
}

/** Store a successful login (token + user) and go to the dashboard. */
export function useFinishLogin() {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    return (data) => {
        dispatch(setToken(data.token));
        dispatch(setUser(data.user));
        localStorage.setItem("StockVoyager_token", JSON.stringify(data.token));
        localStorage.setItem("StockVoyager_user", JSON.stringify(data.user));
        if (data.toastMessage) toast.success(data.toastMessage);
        navigate("/dashboard/profile");
    };
}

function NiftyCard() {
    const { data } = useMarket({ poll: 0 });
    const [hist, setHist] = useState(null);
    useEffect(() => { fetchIndexHistory("NIFTY 50", "1M").then(setHist).catch(() => {}); }, []);
    const n = data?.indices?.find((i) => i.index === "NIFTY 50");
    return (
        <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur p-4">
            <div className="flex items-center justify-between text-sm">
                <span className="text-white/80">NIFTY 50 · live</span>
                <span className="tnum font-semibold">{n ? n.last.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "—"}</span>
            </div>
            <div className={cx("text-right text-xs tnum mt-0.5", n?.pChange >= 0 ? "text-[#b9f3df]" : "text-[#ffc2c6]")}>{n ? pct(n.pChange) : ""}</div>
            <Sparkline points={hist || []} width={300} height={56} stroke="#ffffff" fill className="w-full h-auto mt-2" />
            <div className="text-[11px] text-white/60 mt-1">Last month</div>
        </div>
    );
}

export function AuthLayout({ title, subtitle, children, footer }) {
    usePageTitle(title);
    return (
        <div className="min-h-screen bg-page grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            <aside className="relative hidden lg:flex flex-col justify-between p-10 xl:p-14 text-white overflow-hidden bg-[radial-gradient(120%_120%_at_0%_0%,#2a8bff_0%,#006BED_45%,#003f99_100%)]">
                <div className="absolute -right-24 -bottom-24 w-[420px] h-[420px] rounded-full bg-white/5" aria-hidden="true" />
                <div className="absolute right-20 top-32 w-40 h-40 rounded-full bg-white/5" aria-hidden="true" />
                <div className="relative flex items-center gap-2.5" aria-label="StockVoyager">
                    <svg width="30" height="30" viewBox="0 0 28 28" aria-hidden="true"><path d="M14 2 25 8v12l-11 6L3 20V8z" fill="#7fc4ff" /><path d="M14 8l6 3.5v7L14 22l-6-3.5v-7z" fill="#fff" /></svg>
                    <span className="font-semibold tracking-[0.22em] text-[15px]">STOCKVOYAGER</span>
                </div>
                <div className="relative max-w-[440px]">
                    <h2 className="text-[38px] xl:text-[44px] leading-[1.05] font-medium tracking-[-0.035em]">Learn the market with ₹10 lakh of practice money.</h2>
                    <p className="text-white/75 mt-4 text-[15px] leading-relaxed">Trade real NSE stocks at live prices, track a portfolio, and play games that teach how investing works. No real money involved.</p>
                    <div className="mt-8"><NiftyCard /></div>
                </div>
                <div className="relative flex gap-6 text-sm text-white/70">
                    <span>Trade</span><span>Track</span><span>Play &amp; learn</span>
                </div>
            </aside>
            <main className="flex items-center justify-center px-5 py-10 sm:px-10">
                <div className="w-full max-w-[400px]">
                    <img src={logo} alt="StockVoyager" width={170} className="lg:hidden mb-8 dark:invert dark:hue-rotate-180 dark:mix-blend-lighten" />
                    <h1 className="text-[28px] font-medium tracking-[-0.03em]">{title}</h1>
                    {subtitle && <p className="text-muted mt-1">{subtitle}</p>}
                    <div className="mt-7">{children}</div>
                    {footer && <div className="mt-8 text-sm text-muted text-center">{footer}</div>}
                </div>
            </main>
        </div>
    );
}

export const Field = React.forwardRef(function Field({ id, label, error, hint, right, className, ...rest }, ref) {
    return (
        <div className={className}>
            <div className="flex items-center justify-between mb-1.5">
                <label htmlFor={id} className="text-sm font-medium text-ink">{label}</label>
                {right}
            </div>
            <input id={id} ref={ref} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} {...rest}
                className={cx("h-11 w-full rounded-xl border bg-surface px-3.5 text-[15px] outline-none transition placeholder:text-faint",
                    error ? "border-down/60 focus:ring-4 focus:ring-down/10" : "border-line focus:border-accent/50 focus:ring-4 focus:ring-accent/10")} />
            {error ? <p id={`${id}-err`} className="text-xs text-down mt-1.5">{error}</p> : hint ? <p className="text-xs text-muted mt-1.5">{hint}</p> : null}
        </div>
    );
});

export const PasswordField = React.forwardRef(function PasswordField({ id, label, error, right, ...rest }, ref) {
    const [show, setShow] = useState(false);
    return (
        <div>
            <div className="flex items-center justify-between mb-1.5">
                <label htmlFor={id} className="text-sm font-medium text-ink">{label}</label>
                {right}
            </div>
            <div className="relative">
                <input id={id} ref={ref} type={show ? "text" : "password"} aria-invalid={!!error} {...rest}
                    className={cx("h-11 w-full rounded-xl border bg-surface pl-3.5 pr-11 text-[15px] outline-none transition placeholder:text-faint",
                        error ? "border-down/60 focus:ring-4 focus:ring-down/10" : "border-line focus:border-accent/50 focus:ring-4 focus:ring-accent/10")} />
                <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 grid place-items-center rounded-lg text-muted hover:text-ink">
                    {show ? <FiEyeOff /> : <FiEye />}
                </button>
            </div>
            {error && <p className="text-xs text-down mt-1.5">{error}</p>}
        </div>
    );
});

export function strengthOf(pw = "") {
    let s = 0;
    if (pw.length >= 8) s++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
    if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
    if (pw.length >= 12 && s === 3) s = 3;
    return pw ? Math.max(1, s) : 0;
}

export function StrengthMeter({ password }) {
    const s = strengthOf(password);
    const labels = ["", "Weak", "Okay", "Strong"];
    const colors = ["", "bg-down", "bg-gold", "bg-up"];
    return (
        <div className="mt-2" aria-live="polite">
            <div className="flex gap-1.5">{[1, 2, 3].map((i) => <span key={i} className={cx("h-1 flex-1 rounded-full transition-colors", s >= i ? colors[s] : "bg-sunken")} />)}</div>
            {password && <div className="text-xs text-muted mt-1.5">{labels[s]} password{s < 3 ? ". Use 8+ characters with upper and lower case, a number and a symbol." : ""}</div>}
        </div>
    );
}

export function Divider({ children = "or" }) {
    return <div className="flex items-center gap-3 my-5 text-xs text-muted"><span className="h-px flex-1 bg-line" />{children}<span className="h-px flex-1 bg-line" /></div>;
}

/** A4: one click into a sample account. */
export function DemoButton() {
    const finish = useFinishLogin();
    const [busy, setBusy] = useState(false);
    const go = async () => {
        setBusy(true);
        try {
            const res = await axios.post(authenticationEndpoints.DEMO_API);
            if (res.data.success) finish(res.data);
        } catch (e) {
            toast.error(e?.response?.data?.toastMessage || "Couldn't start the demo. Check that the server is running.");
        }
        setBusy(false);
    };
    return <Button kind="ghost" size="lg" className="w-full" onClick={go} disabled={busy}>{busy ? "Setting up your demo…" : "Try the demo account"}</Button>;
}

/** A5: Google Identity Services button; shown only when a client ID is configured. */
export function GoogleButton() {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    const finish = useFinishLogin();
    const ref = React.useRef(null);
    useEffect(() => {
        if (!clientId) return;
        const init = () => {
            window.google.accounts.id.initialize({
                client_id: clientId,
                callback: async ({ credential }) => {
                    try {
                        const res = await axios.post(authenticationEndpoints.GOOGLE_API, { credential });
                        if (res.data.success) finish(res.data);
                    } catch (e) { toast.error(e?.response?.data?.toastMessage || "Google sign-in failed"); }
                },
            });
            window.google.accounts.id.renderButton(ref.current, { theme: "outline", size: "large", width: 400, text: "continue_with", shape: "pill" });
        };
        if (window.google?.accounts) return init();
        const s = document.createElement("script");
        s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.onload = init;
        document.head.appendChild(s);
    }, [clientId]); // eslint-disable-line
    if (!clientId) return null;
    return <div ref={ref} className="flex justify-center min-h-[44px]" />;
}

export function apiError(e, fallback) {
    toast.error(e?.response?.data?.toastMessage || fallback);
}
