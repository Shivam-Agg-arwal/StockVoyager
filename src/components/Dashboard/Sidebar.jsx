import React, { useState } from "react";
import { MdDashboard, MdOutlineSettings } from "react-icons/md";
import { RiStockLine } from "react-icons/ri";
import { CiStopwatch } from "react-icons/ci";
import { FaHandHoldingDollar } from "react-icons/fa6";
import { GiCalculator, GiGamepad } from "react-icons/gi";
import { VscSignOut } from "react-icons/vsc";
import { useDispatch } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { setToken } from "../slices/authSlice";
import { setUser } from "../slices/profileSlice";
import ConfirmationModal from "../common/ConfirmationModal";

// Same icon-only sidebar as before. G6: hover/focus shows a small label.
export const ITEMS = [
    { to: "/dashboard/profile", label: "Dashboard", icon: <MdDashboard /> },
    { to: "/dashboard/tradeCenter", label: "Trade Center", icon: <FaHandHoldingDollar />, also: ["/dashboard/stockView"] },
    { to: "/dashboard/portfolio", label: "Portfolio", icon: <RiStockLine /> },
    { to: "/dashboard/watchlist", label: "Watchlist", icon: <CiStopwatch /> },
    { to: "/dashboard/gamingHub", label: "Games", icon: <GiGamepad />, prefix: true },
    { to: "/dashboard/investmentCalculator", label: "Calculator", icon: <GiCalculator /> },
    { to: "/dashboard/setting", label: "Settings", icon: <MdOutlineSettings /> },
];

function Tip({ label, children }) {
    return (
        <div className="relative group flex justify-center">
            {children}
            <span role="tooltip" className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 whitespace-nowrap rounded-md bg-[#0a1628] dark:bg-[#e8eef7] px-2.5 py-1 text-xs font-medium text-white dark:text-[#0a1628] opacity-0 -translate-x-1 transition duration-150 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 shadow-pop">
                {label}
            </span>
        </div>
    );
}

// Log out with the confirmation dialog; shared by the sidebar and the phone tab bar.
export function useLogout() {
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const [confirmationModal, setConfirmationModal] = useState(null);
    const logout = () => {
        dispatch(setToken(null));
        dispatch(setUser(null));
        localStorage.clear();
        toast.success("Logged out");
        navigate("/login");
    };
    const ask = () =>
        setConfirmationModal({
            text1: "Log out of StockVoyager?",
            text2: "Your portfolio, watchlists and credits are saved. Log back in any time to pick up where you left off.",
            btnText1: "Log out",
            btnHandler1: logout,
            btnText2: "Cancel",
            btnHandler2: () => setConfirmationModal(null),
        });
    const dialog = confirmationModal ? <ConfirmationModal confirmationModal={confirmationModal} /> : null;
    return { ask, dialog };
}

export const isActivePath = (pathname, it) =>
    pathname === it.to || (it.prefix && pathname.startsWith(it.to)) || (it.also || []).some((p) => pathname.startsWith(p));

const Sidebar = () => {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const { ask, dialog } = useLogout();
    const isActive = (it) => isActivePath(pathname, it);

    return (
        <aside className="hidden md:block bg-surface border-r border-line w-[60px] shrink-0">
        <nav aria-label="Main" className="sticky top-16 flex flex-col w-[60px] h-[calc(100vh-4rem)] items-center py-5">
            <div className="flex flex-col gap-6">
                {ITEMS.map((it) => (
                    <Tip key={it.to} label={it.label}>
                        <button
                            type="button"
                            aria-label={it.label}
                            aria-current={isActive(it) ? "page" : undefined}
                            onClick={() => navigate(it.to)}
                            className={`text-[28px] transition-colors duration-300 hover:text-theme dark:hover:text-accent focus-visible:outline-none focus-visible:text-theme ${isActive(it) ? "text-blue dark:text-accent" : "text-grey"}`}
                        >
                            {it.icon}
                        </button>
                    </Tip>
                ))}
                <Tip label="Log out">
                    <button
                        type="button"
                        aria-label="Log out"
                        className="text-grey text-[28px] transition-colors duration-200 hover:text-theme"
                        onClick={ask}
                    >
                        <VscSignOut />
                    </button>
                </Tip>
            </div>
            {dialog}
        </nav>
        </aside>
    );
};

export default Sidebar;
