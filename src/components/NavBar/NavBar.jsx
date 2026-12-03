import React from "react";
import { NavLink } from "react-router-dom";
import { useSelector } from "react-redux";
import logo from "../../assets/logo/StockVoyageNavbar.jpg";
import SearchBox from "./SearchBox";
import MarketChip from "./MarketChip";
import { useTheme } from "../../utils/theme";

// Same layout as before: logo · search · profile. Adds market status (G4) and a theme toggle (G5).
function NavBar() {
    const { user } = useSelector((state) => state.profile);
    const [theme, setTheme] = useTheme();

    return (
        <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur border-b border-line">
            <div className="flex items-center justify-between gap-2 sm:gap-4 px-3 md:px-6 h-16 md:w-11/12 mx-auto">
                <NavLink to="/dashboard/profile" className="shrink-0" aria-label="StockVoyager home">
                    <img src={logo} alt="StockVoyager" className="w-[120px] sm:w-[190px] dark:invert dark:hue-rotate-180 dark:mix-blend-lighten" />
                </NavLink>

                <div className="flex-1 min-w-0 max-w-[700px]">
                    <SearchBox />
                </div>

                <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                    <MarketChip />
                    <button
                        type="button"
                        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                        className="w-9 h-9 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-sunken transition"
                        aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                        title={theme === "dark" ? "Light mode" : "Dark mode"}
                    >
                        {theme === "dark" ? (
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
                        ) : (
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
                        )}
                    </button>
                    <NavLink to="/dashboard/profile" className="flex items-center gap-3 rounded-full pr-1 hover:opacity-90">
                        <img src={user.image} alt="" width={38} height={38} className="w-9 h-9 sm:w-[38px] sm:h-[38px] shrink-0 rounded-full object-cover ring-2 ring-surface shadow-[0_0_0_3px_rgb(var(--line))]" />
                        <div className="hidden md:block leading-tight">
                            <div className="text-sm font-semibold text-ink">{user.firstName} {user.lastName}</div>
                            <div className="text-xs text-muted">{user.emailID}</div>
                        </div>
                    </NavLink>
                </div>
            </div>
        </header>
    );
}

export default NavBar;
