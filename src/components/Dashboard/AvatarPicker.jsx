// Choose a ready-made cartoon avatar: pick a style, pick a face, shuffle for more.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiRefreshCw, FiX, FiCheck } from "react-icons/fi";
import { AVATAR_STYLES, avatarUrl, randomSeeds, avatarStyleOf } from "../../utils/avatars";
import { setAvatar } from "../../api/me";
import { Button, cx } from "../ui";

export default function AvatarPicker({ current, onClose }) {
    const [style, setStyle] = useState(avatarStyleOf(current) || "notionists");
    const [seeds, setSeeds] = useState(() => randomSeeds(15));
    const [chosen, setChosen] = useState(null);
    const [busy, setBusy] = useState(false);
    const first = useRef(null);

    useEffect(() => {
        first.current?.focus();
        const esc = (e) => e.key === "Escape" && onClose();
        document.addEventListener("keydown", esc);
        const overflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = overflow; };
    }, [onClose]);

    const save = async () => {
        if (!chosen) return;
        setBusy(true);
        try { await setAvatar(style, chosen); onClose(); } catch (e) { setBusy(false); }
    };

    return createPortal(
        <div className="fixed inset-0 z-[1000] grid place-items-center overflow-auto p-4 bg-[#0a1628]/40 backdrop-blur-sm animate-fadeUp"
            onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div role="dialog" aria-modal="true" aria-labelledby="avatar-title" className="w-full max-w-[560px] rounded-2xl border border-line bg-surface shadow-pop p-5 sm:p-6">
                <div className="flex items-start gap-4">
                    <img src={chosen ? avatarUrl(style, chosen) : current} alt="" width={64} height={64} className="w-16 h-16 rounded-full ring-4 ring-soft bg-soft shrink-0" />
                    <div className="min-w-0 flex-1">
                        <h2 id="avatar-title" className="text-lg font-semibold tracking-[-0.01em]">Choose your avatar</h2>
                        <p className="text-sm text-muted">Shown in the top bar and on leaderboards. You can switch any time.</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-sunken"><FiX /></button>
                </div>

                <div className="flex gap-1.5 overflow-x-auto mt-5 pb-1" role="tablist" aria-label="Avatar style">
                    {AVATAR_STYLES.map((s, i) => (
                        <button key={s.id} ref={i === 0 ? first : undefined} role="tab" type="button" aria-selected={style === s.id}
                            onClick={() => { setStyle(s.id); setChosen(null); }}
                            className={cx("h-8 px-3 rounded-full text-[13px] font-medium border whitespace-nowrap transition", style === s.id ? "bg-soft text-accent border-accent/30" : "bg-surface text-muted border-line hover:text-ink")}>
                            {s.label}
                        </button>
                    ))}
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5 mt-4" role="listbox" aria-label="Avatars">
                    {seeds.map((seed) => {
                        const on = chosen === seed;
                        return (
                            <button key={`${style}-${seed}`} type="button" role="option" aria-selected={on} aria-label={`Avatar ${seed}`} onClick={() => setChosen(seed)}
                                className={cx("relative aspect-square rounded-2xl p-1.5 border transition bg-sunken/40", on ? "border-accent ring-2 ring-accent/30" : "border-line hover:border-accent/40")}>
                                <img src={avatarUrl(style, seed)} alt="" loading="lazy" className="w-full h-full rounded-full" />
                                {on && <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-accent text-white grid place-items-center text-[11px]"><FiCheck /></span>}
                            </button>
                        );
                    })}
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-5">
                    <Button kind="quiet" onClick={() => { setSeeds(randomSeeds(15)); setChosen(null); }}><FiRefreshCw /> Show more</Button>
                    <span className="flex-1" />
                    <Button kind="ghost" onClick={onClose}>Cancel</Button>
                    <Button kind="primary" disabled={!chosen || busy} onClick={save}>{busy ? "Saving…" : "Use this avatar"}</Button>
                </div>
            </div>
        </div>,
        document.body
    );
}
