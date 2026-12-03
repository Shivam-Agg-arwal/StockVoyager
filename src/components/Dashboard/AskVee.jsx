// Ask Vee: a small AI chat that knows the user's virtual portfolio. Floating button on every dashboard page.
import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { FiX, FiSend } from "react-icons/fi";
import { Mascot } from "./GamingHub/GameZone";
import { askVee, aiStatus } from "../../api/ai";
import { cx } from "../ui";

// the chat shows plain text; drop any markdown the model still adds
const plain = (t) => String(t || "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "").replace(/^\s*\*\s+/gm, "- ").trim();
const SUGGESTIONS = ["How is my portfolio doing?", "Which of my stocks lost the most?", "What is a P/E ratio?", "SIP kya hota hai?", "Explain what an ETF is"];

export default function AskVee() {
    const { pathname } = useLocation();
    const [open, setOpen] = useState(false);
    const [msgs, setMsgs] = useState([]);       // { role, content, error? }
    const [text, setText] = useState("");
    const [busy, setBusy] = useState(false);
    const [left, setLeft] = useState(null);
    const listRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => { if (open) { inputRef.current?.focus(); aiStatus().then((s) => s && setLeft(s.left)); } }, [open]);
    useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }); }, [msgs, busy]);
    useEffect(() => {
        if (!open) return undefined;
        const esc = (e) => e.key === "Escape" && setOpen(false);
        document.addEventListener("keydown", esc);
        return () => document.removeEventListener("keydown", esc);
    }, [open]);

    // the game zone is a full-screen arena; Vee stays out of it
    if (/\/gamingHub\/.+/.test(pathname)) return null;

    const send = async (q) => {
        const question = (q ?? text).trim();
        if (!question || busy) return;
        const history = [...msgs.filter((m) => !m.error), { role: "user", content: question }];
        setMsgs((m) => [...m, { role: "user", content: question }]);
        setText("");
        setBusy(true);
        const r = await askVee(history.map(({ role, content }) => ({ role, content })));
        setBusy(false);
        if (r.error) setMsgs((m) => [...m, { role: "assistant", content: r.error, error: true }]);
        else { setMsgs((m) => [...m, { role: "assistant", content: plain(r.answer) }]); setLeft(r.left); }
    };

    return (
        <>
            {!open && (
                <button type="button" onClick={() => setOpen(true)} aria-label="Ask Vee, your AI guide"
                    className="fixed z-[55] right-4 md:right-6 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] md:bottom-6 flex items-center gap-2 rounded-full bg-surface border border-line shadow-pop pl-1.5 pr-4 py-1.5 hover:border-accent/40 transition">
                    <Mascot size={36} />
                    <span className="text-sm font-semibold">Ask Vee</span>
                </button>
            )}
            {open && (
                <div role="dialog" aria-label="Ask Vee" className="fixed z-[56] inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:inset-x-auto md:right-6 md:bottom-6 md:w-[380px] h-[min(560px,calc(100vh-9rem))] flex flex-col rounded-2xl border border-line bg-surface shadow-pop animate-fadeUp overflow-hidden">
                    <div className="flex items-center gap-3 px-4 py-3 border-b border-line bg-[radial-gradient(120%_140%_at_0%_0%,#2a8bff_0%,#006BED_55%,#0052c2_100%)] text-white">
                        <Mascot size={38} />
                        <div className="min-w-0 flex-1">
                            <div className="font-semibold leading-tight">Vee</div>
                            <div className="text-[11px] text-white/75">{left != null ? `${left} free questions left today` : "Your AI guide · knows your virtual portfolio"}</div>
                        </div>
                        <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="w-8 h-8 grid place-items-center rounded-full hover:bg-white/15"><FiX /></button>
                    </div>

                    <div ref={listRef} className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5" aria-live="polite">
                        {msgs.length === 0 && (
                            <div className="text-sm text-muted">
                                <p className="mb-3">Hi! Ask me about your portfolio, a stock, or any money word. English, Hindi or Hinglish, all fine.</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {SUGGESTIONS.map((s) => <button key={s} type="button" onClick={() => send(s)} className="text-[12.5px] px-2.5 py-1.5 rounded-full border border-line text-ink hover:border-accent/40 hover:bg-soft/40">{s}</button>)}
                                </div>
                            </div>
                        )}
                        {msgs.map((m, i) => (
                            <div key={i} className={cx("max-w-[88%] text-[14px] leading-relaxed whitespace-pre-wrap rounded-2xl px-3.5 py-2.5",
                                m.role === "user" ? "ml-auto bg-accent text-white rounded-br-md" : m.error ? "bg-goldsoft text-gold rounded-bl-md" : "bg-sunken text-ink rounded-bl-md")}>
                                {m.content}
                            </div>
                        ))}
                        {busy && <div className="bg-sunken rounded-2xl rounded-bl-md px-3.5 py-3 w-16 flex gap-1" aria-label="Vee is typing">{[0, 1, 2].map((d) => <span key={d} className="w-1.5 h-1.5 rounded-full bg-muted animate-pulseDot" style={{ animationDelay: `${d * 0.2}s` }} />)}</div>}
                    </div>

                    <form onSubmit={(e) => { e.preventDefault(); send(); }} className="border-t border-line p-2.5 flex gap-2">
                        <label htmlFor="vee-input" className="sr-only">Ask Vee</label>
                        <input id="vee-input" ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Ask anything about money…" autoComplete="off"
                            className="flex-1 min-w-0 h-10 rounded-xl border border-line bg-sunken/60 px-3 text-sm outline-none focus:border-accent/40 focus:bg-surface" />
                        <button type="submit" disabled={!text.trim() || busy} aria-label="Send" className="w-10 h-10 rounded-xl bg-accent text-white grid place-items-center disabled:opacity-40"><FiSend /></button>
                    </form>
                    <p className="text-[10.5px] text-muted text-center pb-2 -mt-1">AI can make mistakes. Learning only, not investment advice.</p>
                </div>
            )}
        </>
    );
}
