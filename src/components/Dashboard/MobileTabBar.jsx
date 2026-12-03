// Phones only: bottom tab bar (the icon sidebar stays on tablets and desktop).
import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { MdDashboard } from "react-icons/md";
import { RiStockLine } from "react-icons/ri";
import { FaHandHoldingDollar } from "react-icons/fa6";
import { GiGamepad } from "react-icons/gi";
import { FiMoreHorizontal } from "react-icons/fi";
import { VscSignOut } from "react-icons/vsc";
import { ITEMS, isActivePath, useLogout } from "./Sidebar";
import { cx } from "../ui";

const TABS = [
    { to: "/dashboard/profile", label: "Home", icon: <MdDashboard /> },
    { to: "/dashboard/tradeCenter", label: "Trade", icon: <FaHandHoldingDollar />, also: ["/dashboard/stockView"] },
    { to: "/dashboard/portfolio", label: "Portfolio", icon: <RiStockLine /> },
    { to: "/dashboard/gamingHub", label: "Games", icon: <GiGamepad />, prefix: true },
];
const MORE = ITEMS.filter((it) => !TABS.some((t) => t.to === it.to));

export default function MobileTabBar() {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const { ask, dialog } = useLogout();
    const [more, setMore] = useState(false);
    useEffect(() => setMore(false), [pathname]);
    const moreActive = MORE.some((it) => isActivePath(pathname, it));
    // the game zone is a full-screen arena; keep the bar out of it
    if (/\/gamingHub\/.+/.test(pathname)) return dialog;

    return (
        <>
            {more && (
                <div className="md:hidden fixed inset-0 z-[60] bg-[#0a1628]/30" onClick={() => setMore(false)}>
                    <div role="menu" aria-label="More" onClick={(e) => e.stopPropagation()}
                        className="absolute left-3 right-3 rounded-2xl border border-line bg-surface shadow-pop p-2 animate-fadeUp"
                        style={{ bottom: "calc(72px + env(safe-area-inset-bottom, 0px))" }}>
                        {MORE.map((it) => (
                            <button key={it.to} role="menuitem" type="button" onClick={() => navigate(it.to)}
                                className={cx("w-full flex items-center gap-3 h-12 px-3 rounded-xl text-[15px] font-medium", isActivePath(pathname, it) ? "bg-soft text-accent" : "text-ink hover:bg-sunken")}>
                                <span className="text-[22px] text-grey">{it.icon}</span>{it.label}
                            </button>
                        ))}
                        <button role="menuitem" type="button" onClick={() => { setMore(false); ask(); }} className="w-full flex items-center gap-3 h-12 px-3 rounded-xl text-[15px] font-medium text-down hover:bg-downsoft">
                            <span className="text-[22px]"><VscSignOut /></span>Log out
                        </button>
                    </div>
                </div>
            )}
            <nav aria-label="Main" className="md:hidden fixed bottom-0 inset-x-0 z-[61] bg-surface/95 backdrop-blur border-t border-line"
                style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)", paddingLeft: "env(safe-area-inset-left, 0px)", paddingRight: "env(safe-area-inset-right, 0px)" }}>
                <div className="grid grid-cols-5 h-16">
                    {TABS.map((it) => {
                        const on = isActivePath(pathname, it);
                        return (
                            <button key={it.to} type="button" aria-current={on ? "page" : undefined} onClick={() => navigate(it.to)}
                                className={cx("flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium", on ? "text-accent" : "text-muted")}>
                                <span className="text-[22px]">{it.icon}</span>{it.label}
                            </button>
                        );
                    })}
                    <button type="button" aria-expanded={more} aria-haspopup="menu" onClick={() => setMore((v) => !v)}
                        className={cx("flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium", more || moreActive ? "text-accent" : "text-muted")}>
                        <span className="text-[22px]"><FiMoreHorizontal /></span>More
                    </button>
                </div>
            </nav>
            {dialog}
        </>
    );
}
