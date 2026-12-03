// App toasts: a compact, dark "inverse" pill (light in dark mode) with a title, an optional second line,
// and optional actions like "View" or "Undo". Bottom-centre on every screen, above the phone tab bar.
//
// Use the normal react-hot-toast calls; extra options are read from the toast:
//   toast.success("Added TCS to your watchlist", { description: "…", action: { label: "View", to: "/dashboard/watchlist" }, undo: () => … })
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Toaster, ToastBar, toast } from "react-hot-toast";
import { FiCheck, FiX, FiAlertCircle, FiInfo } from "react-icons/fi";

const ICON = {
    success: <FiCheck />,
    error: <FiAlertCircle />,
    loading: <span className="block w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />,
    blank: <FiInfo />,
};
const TINT = { success: "text-[#3fd8a5] dark:text-up", error: "text-[#ff8a8d] dark:text-down", loading: "text-[#8cc0ff] dark:text-accent", blank: "text-[#8cc0ff] dark:text-accent" };

function useIsPhone() {
    const q = "(max-width: 767px)";
    const [m, setM] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
    useEffect(() => {
        const mq = window.matchMedia(q);
        const on = () => setM(mq.matches);
        mq.addEventListener("change", on);
        return () => mq.removeEventListener("change", on);
    }, []);
    return m;
}

export default function AppToaster() {
    const phone = useIsPhone();
    const navigate = useNavigate();
    return (
        <Toaster
            position="bottom-center"
            gutter={8}
            containerStyle={{ bottom: phone ? "calc(80px + env(safe-area-inset-bottom, 0px))" : 28 }}
            toastOptions={{
                duration: 4000,
                success: { duration: 3500 },
                error: { duration: 6000 },
                style: { background: "transparent", boxShadow: "none", padding: 0, maxWidth: 440 },
            }}
        >
            {(t) => (
                <ToastBar toast={t} style={{ ...t.style, animation: t.visible ? "sv-toast-in .32s cubic-bezier(.2,.9,.25,1)" : "sv-toast-out .18s ease-in forwards" }}>
                    {({ message }) => {
                        const kind = ICON[t.type] ? t.type : "blank";
                        // one-line server messages like "Not enough virtual cash: this order costs …" become title + detail
                        let title = message, detail = t.description;
                        if (!detail && typeof t.message === "string") {
                            const i = t.message.indexOf(": ");
                            if (i >= 6 && i <= 48) {
                                title = t.message.slice(0, i);
                                const rest = t.message.slice(i + 2);
                                detail = rest.charAt(0).toUpperCase() + rest.slice(1);
                            }
                        }
                        const close = () => toast.dismiss(t.id);
                        const actions = [
                            t.undo && { label: "Undo", run: () => { close(); t.undo(); } },
                            t.action && { label: t.action.label, run: () => { close(); if (t.action.to) navigate(t.action.to); else t.action.onClick?.(); } },
                        ].filter(Boolean);
                        return (
                            <div role={t.type === "error" ? "alert" : "status"}
                                className="flex items-center gap-3 w-[min(440px,calc(100vw-24px))] rounded-[14px] bg-[#0f1b2d] dark:bg-[#eef3fb] text-white dark:text-[#0a1628] pl-3.5 pr-1.5 py-2 shadow-[0_18px_40px_-14px_rgba(5,15,35,.55),0_0_0_1px_rgba(255,255,255,.06)]">
                                <span className={`text-[16px] shrink-0 ${TINT[kind]}`} aria-hidden="true">{ICON[kind]}</span>
                                <div className="flex-1 min-w-0 py-1">
                                    <div className="text-[13.5px] font-medium leading-snug [&>div]:!m-0 [&>div]:!justify-start [&>div]:!text-left">{title}</div>
                                    {detail && <div className="text-[12.5px] leading-snug opacity-65 mt-0.5">{detail}</div>}
                                </div>
                                {actions.map((a) => (
                                    <button key={a.label} type="button" onClick={a.run}
                                        className="shrink-0 h-8 px-2.5 rounded-lg text-[13px] font-semibold text-[#8cc0ff] dark:text-accent hover:bg-white/10 dark:hover:bg-black/5 transition">
                                        {a.label}
                                    </button>
                                ))}
                                {t.type !== "loading" && (
                                    <button type="button" onClick={close} aria-label="Dismiss"
                                        className="shrink-0 w-8 h-8 grid place-items-center rounded-lg opacity-50 hover:opacity-100 hover:bg-white/10 dark:hover:bg-black/5 transition">
                                        <FiX />
                                    </button>
                                )}
                            </div>
                        );
                    }}
                </ToastBar>
            )}
        </Toaster>
    );
}
