import React, { useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { FiMail } from "react-icons/fi";
import { authenticationEndpoints } from "../../api/api";
import { Button } from "../ui";
import { AuthLayout, Field, apiError } from "./AuthKit";

export default function ForgotPassword() {
    const [email, setEmail] = useState("");
    const [error, setError] = useState("");
    const [sent, setSent] = useState(false);
    const [busy, setBusy] = useState(false);

    const send = async (e) => {
        e?.preventDefault();
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError("Enter the email you signed up with"); return; }
        setBusy(true);
        try {
            const fd = new FormData();
            fd.append("email", email.trim());
            const res = await axios.post(authenticationEndpoints.RESETPASSTOKEN_API, fd);
            if (res.data.success) { setSent(true); if (sent) toast.success("Link sent again"); }
        } catch (err) { apiError(err, "Couldn't send the reset link. Try again."); }
        setBusy(false);
    };

    return (
        <AuthLayout title={sent ? "Check your inbox" : "Reset your password"}
            subtitle={sent ? <>If an account exists for <b className="text-ink font-medium">{email}</b>, a reset link is on its way.</> : "Enter your email and we'll send you a link to set a new password."}
            footer={<Link to="/login" className="text-accent font-medium hover:underline">← Back to login</Link>}>
            {sent ? (
                <div className="flex flex-col gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-soft text-accent grid place-items-center text-2xl"><FiMail /></div>
                    <p className="text-sm text-muted">The link works once and expires soon. Check spam if you don't see it in a few minutes.</p>
                    <Button kind="ghost" size="lg" className="w-full" onClick={send} disabled={busy}>{busy ? "Sending…" : "Resend link"}</Button>
                </div>
            ) : (
                <form onSubmit={send} className="flex flex-col gap-4" noValidate>
                    <Field id="fp-email" label="Email" type="email" autoComplete="email" placeholder="you@example.com" value={email}
                        onChange={(e) => { setEmail(e.target.value); setError(""); }} error={error} />
                    <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</Button>
                </form>
            )}
        </AuthLayout>
    );
}
