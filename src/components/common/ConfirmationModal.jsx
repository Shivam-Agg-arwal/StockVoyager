// Confirmation dialog (used for logout). Same props as before:
// { text1, text2, btnText1, btnHandler1 (confirm), btnText2, btnHandler2 (cancel), danger?, icon? }
import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { VscSignOut } from "react-icons/vsc";
import { Button } from "../ui";

export default function ConfirmationModal({ confirmationModal: m }) {
    const cancelRef = useRef(null);
    const danger = m?.danger ?? true;

    useEffect(() => {
        const prev = document.activeElement;
        cancelRef.current?.focus();
        const onKey = (e) => { if (e.key === "Escape") m?.btnHandler2?.(); };
        document.addEventListener("keydown", onKey);
        const overflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = overflow;
            prev?.focus?.();
        };
    }, [m]);

    if (!m) return null;
    return createPortal(
        <div className="fixed inset-0 z-[1000] grid place-items-center p-4 bg-[#0a1628]/40 backdrop-blur-sm animate-fadeUp"
            onMouseDown={(e) => e.target === e.currentTarget && m.btnHandler2?.()}>
            <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc"
                className="w-full max-w-[380px] rounded-2xl border border-line bg-surface shadow-pop p-6 text-center">
                <div className={`mx-auto w-12 h-12 rounded-2xl grid place-items-center text-xl ${danger ? "bg-downsoft text-down" : "bg-soft text-accent"}`}>
                    {m.icon || <VscSignOut />}
                </div>
                <h2 id="confirm-title" className="text-lg font-semibold tracking-[-0.01em] mt-4">{m.text1}</h2>
                {m.text2 && <p id="confirm-desc" className="text-sm text-muted mt-1.5 leading-relaxed">{m.text2}</p>}
                <div className="grid grid-cols-2 gap-2.5 mt-6">
                    <Button ref={cancelRef} kind="ghost" onClick={m.btnHandler2}>{m.btnText2 || "Cancel"}</Button>
                    <Button kind={danger ? "sell" : "primary"} onClick={m.btnHandler1}>{m.btnText1 || "Confirm"}</Button>
                </div>
            </div>
        </div>,
        document.body
    );
}
