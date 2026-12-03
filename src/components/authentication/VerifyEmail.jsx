// A3: six boxes that auto-advance, accept paste, and a resend timer.
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import axios from "axios";
import toast from "react-hot-toast";
import { authenticationEndpoints } from "../../api/api";
import { Button, cx } from "../ui";
import { AuthLayout, apiError } from "./AuthKit";

const LEN = 6, WAIT = 30;

export default function VerifyEmail() {
    const navigate = useNavigate();
    const { signupData } = useSelector((s) => s.auth);
    const [digits, setDigits] = useState(Array(LEN).fill(""));
    const [busy, setBusy] = useState(false);
    const [wait, setWait] = useState(WAIT);
    const [error, setError] = useState("");
    const refs = useRef([]);

    useEffect(() => { refs.current[0]?.focus(); }, []);
    useEffect(() => { if (wait <= 0) return; const id = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(id); }, [wait]);

    const code = digits.join("");
    const setAt = (i, v) => setDigits((d) => { const n = [...d]; n[i] = v; return n; });

    const onChange = (i, v) => {
        const only = v.replace(/\D/g, "");
        setError("");
        if (only.length > 1) return fill(only, i);
        setAt(i, only);
        if (only && i < LEN - 1) refs.current[i + 1]?.focus();
    };
    const fill = (text, from = 0) => {
        const chars = text.replace(/\D/g, "").slice(0, LEN - from).split("");
        setDigits((d) => { const n = [...d]; chars.forEach((c, k) => { n[from + k] = c; }); return n; });
        refs.current[Math.min(LEN - 1, from + chars.length)]?.focus();
    };
    const onKey = (i, e) => {
        if (e.key === "Backspace" && !digits[i] && i > 0) { refs.current[i - 1]?.focus(); setAt(i - 1, ""); }
        if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
        if (e.key === "ArrowRight" && i < LEN - 1) refs.current[i + 1]?.focus();
    };

    const submit = async (e) => {
        e?.preventDefault();
        if (code.length < LEN) { setError("Enter all 6 digits"); return; }
        setBusy(true);
        try {
            const fd = new FormData();
            ["email", "firstName", "lastName", "password", "confirmPassword"].forEach((k) => fd.append(k, signupData[k]));
            fd.append("otp", code);
            const res = await axios.post(authenticationEndpoints.SIGNUP_API, fd);
            if (res.data.success) { toast.success("Account created. Log in to start."); navigate("/login"); }
        } catch (err) {
            setError(err?.response?.data?.toastMessage || "That code didn't work. Check it and try again.");
        }
        setBusy(false);
    };
    useEffect(() => { if (code.length === LEN && !busy) submit(); }, [code]); // eslint-disable-line

    const resend = async () => {
        try {
            const res = await axios.post(authenticationEndpoints.SENDOTP_API, { email: signupData.email });
            if (res.data.success) { toast.success("New code sent"); setWait(WAIT); setDigits(Array(LEN).fill("")); refs.current[0]?.focus(); }
        } catch (err) { apiError(err, "Couldn't resend the code"); }
    };

    return (
        <AuthLayout title="Check your email" subtitle={<>We sent a 6-digit code to <b className="text-ink font-medium">{signupData?.email}</b>.</>}
            footer={<button type="button" onClick={() => navigate("/signup")} className="text-accent font-medium hover:underline">Use a different email</button>}>
            <form onSubmit={submit} className="flex flex-col gap-5">
                <div className="flex justify-between gap-2" onPaste={(e) => { e.preventDefault(); fill(e.clipboardData.getData("text")); }}>
                    {digits.map((d, i) => (
                        <input key={i} ref={(el) => (refs.current[i] = el)} value={d} inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"}
                            aria-label={`Digit ${i + 1}`} maxLength={LEN} onChange={(e) => onChange(i, e.target.value)} onKeyDown={(e) => onKey(i, e)}
                            className={cx("w-12 h-14 sm:w-14 sm:h-16 rounded-xl border bg-surface text-center text-2xl font-semibold tnum outline-none transition",
                                error ? "border-down/60" : d ? "border-accent/50 bg-soft/50" : "border-line", "focus:border-accent focus:ring-4 focus:ring-accent/10")} />
                    ))}
                </div>
                {error && <p className="text-sm text-down -mt-2">{error}</p>}
                <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Checking…" : "Verify and create account"}</Button>
                <div className="text-sm text-center text-muted">
                    Didn't get it?{" "}
                    {wait > 0 ? <span className="tnum">Resend in 0:{String(wait).padStart(2, "0")}</span>
                        : <button type="button" onClick={resend} className="text-accent font-medium hover:underline">Resend code</button>}
                </div>
            </form>
        </AuthLayout>
    );
}
