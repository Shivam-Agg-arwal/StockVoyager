// Shared look for the Buy and Sell dialogs.
import React, { useEffect } from "react";
import { RxCross2 } from "react-icons/rx";
import { Logo } from "../../ui";

export function TradeSheet({ title, symbol, company, onClose, children }) {
    useEffect(() => {
        const esc = (e) => e.key === "Escape" && onClose();
        document.addEventListener("keydown", esc);
        return () => document.removeEventListener("keydown", esc);
    }, [onClose]);
    return (
        <div className="fixed inset-0 z-[1000] grid place-items-center overflow-auto bg-[#0a1628]/30 backdrop-blur-sm p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div role="dialog" aria-modal="true" aria-label={`${title} ${symbol}`} className="w-full max-w-[420px] rounded-2xl border border-line bg-surface shadow-pop p-6 animate-fadeUp">
                <div className="flex items-start gap-3 mb-5">
                    <Logo text={company || symbol} size={40} />
                    <div className="min-w-0 flex-1">
                        <div className="label">{title}</div>
                        <div className="font-semibold text-[17px] leading-tight">{symbol}</div>
                        <div className="text-xs text-muted truncate">{company}</div>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-sunken"><RxCross2 /></button>
                </div>
                {children}
            </div>
        </div>
    );
}

export function Row({ label, children, strong }) {
    return (
        <div className="flex items-center justify-between py-2 text-sm">
            <span className="text-muted">{label}</span>
            <span className={`tnum ${strong ? "font-semibold text-ink" : "text-ink"}`}>{children}</span>
        </div>
    );
}
