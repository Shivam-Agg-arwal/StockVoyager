// App-styled toasts: a quiet card with a tinted icon, the app's font and colours (light and dark),
// a close button, and a thin bar showing how long it stays. Placed below the top bar, or above the phone tab bar.
import React, { useEffect, useState } from "react";
import { Toaster, ToastBar, toast } from "react-hot-toast";
import { FiCheck, FiX, FiAlertCircle, FiInfo } from "react-icons/fi";

const KIND = {
    success: { icon: <FiCheck />, tint: "bg-upsoft text-up", bar: "bg-up" },
    error: { icon: <FiAlertCircle />, tint: "bg-downsoft text-down", bar: "bg-down" },
    loading: { icon: <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />, tint: "bg-soft text-accent", bar: "bg-accent" },
    blank: { icon: <FiInfo />, tint: "bg-soft text-accent", bar: "bg-accent" },
};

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
    return (
        <Toaster
            position={phone ? "bottom-center" : "top-right"}
            gutter={10}
            containerStyle={phone ? { bottom: "calc(76px + env(safe-area-inset-bottom, 0px))" } : { top: 76, right: 20 }}
            toastOptions={{
                duration: 4000,
                success: { duration: 3500 },
                error: { duration: 5500 },
                // the look comes from the classes below; clear the library's own card
                style: { background: "transparent", boxShadow: "none", padding: 0, maxWidth: 400 },
            }}
        >
            {(t) => (
                <ToastBar toast={t} style={{ ...t.style, animation: t.visible ? "sv-toast-in .28s cubic-bezier(.2,.8,.2,1)" : "sv-toast-out .2s ease-in forwards" }}>
                    {({ message }) => {
                        const k = KIND[t.type] || KIND.blank;
                        return (
                            <div role={t.type === "error" ? "alert" : "status"}
                                className="sv-toast relative overflow-hidden flex items-start gap-3 w-[min(400px,calc(100vw-32px))] rounded-2xl border border-line bg-surface/95 backdrop-blur shadow-pop pl-3 pr-2 py-3 text-ink">
                                <span className={`mt-px w-7 h-7 shrink-0 rounded-full grid place-items-center text-[15px] ${k.tint}`}>{k.icon}</span>
                                <div className="flex-1 min-w-0 text-[14px] leading-snug pt-1 [&>div]:!m-0 [&>div]:!justify-start [&>div]:!text-left">{message}</div>
                                {t.type !== "loading" && (
                                    <button type="button" onClick={() => toast.dismiss(t.id)} aria-label="Dismiss"
                                        className="w-7 h-7 shrink-0 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-sunken transition">
                                        <FiX />
                                    </button>
                                )}
                                {t.type !== "loading" && t.visible && (
                                    <span aria-hidden="true" className={`sv-toast-timer absolute left-0 bottom-0 h-[2px] opacity-60 ${k.bar}`}
                                        style={{ animationDuration: `${t.duration || 4000}ms` }} />
                                )}
                            </div>
                        );
                    }}
                </ToastBar>
            )}
        </Toaster>
    );
}
