// Watchlist (WL1–WL6): named lists, live cards with sparklines, inline Buy/Remove, price alerts,
// auto-refresh, one-tap popular stocks.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { FiBell, FiPlus, FiX, FiMoreHorizontal, FiCheck } from "react-icons/fi";
import { CiStopwatch } from "react-icons/ci";
import { useHistory, useQuotes } from "../../api/market";
import { addAlert, addToList, createList, deleteList, removeAlert, removeFromList, renameList } from "../../api/me";
import { useTradeModals } from "./TradeModals";
import { ALL_STOCKS, companyName } from "../../utils/stocks";
import { inr, pct, tone } from "../../utils/format";
import { Page, PageHeader, Card, Segmented, Logo, Button, Sparkline, Skeleton, Empty, Pill, cx } from "../ui";

const POPULAR = ["INFY", "HDFCBANK", "ITC", "TCS", "RELIANCE", "ASIANPAINT", "TMPV", "SBIN", "BHARTIARTL", "TITAN"];

function AddStock({ onAdd, exclude }) {
    const [q, setQ] = useState("");
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    const results = useMemo(() => {
        const Q = q.trim().toUpperCase();
        if (!Q) return [];
        return ALL_STOCKS.filter((s) => !exclude.includes(s.SYMBOL) && (s.SYMBOL.startsWith(Q) || s.COMPANY_NAME.toUpperCase().includes(Q))).slice(0, 6);
    }, [q, exclude]);
    useEffect(() => {
        const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
        document.addEventListener("mousedown", close);
        return () => document.removeEventListener("mousedown", close);
    }, []);
    const pick = (s) => { onAdd(s); setQ(""); setOpen(false); };
    return (
        <div ref={ref} className="relative">
            <label htmlFor="wl-add" className="sr-only">Add a stock to this list</label>
            <FiPlus className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input id="wl-add" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
                onKeyDown={(e) => { if (e.key === "Enter" && results[0]) pick(results[0].SYMBOL); if (e.key === "Escape") setOpen(false); }}
                placeholder="Add a stock" autoComplete="off"
                className="h-10 w-56 pl-9 pr-3 text-sm rounded-[10px] bg-surface border border-line outline-none focus:border-accent/40 focus:ring-4 focus:ring-accent/10" />
            {open && results.length > 0 && (
                <div className="absolute right-0 z-30 mt-2 w-72 bg-surface border border-line rounded-xl shadow-pop overflow-hidden animate-fadeUp">
                    {results.map((s) => (
                        <button key={s.SYMBOL} type="button" onClick={() => pick(s.SYMBOL)} className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-soft/60">
                            <Logo text={s.COMPANY_NAME} size={26} />
                            <span className="min-w-0"><span className="block text-sm font-semibold">{s.SYMBOL}</span><span className="block text-xs text-muted truncate">{s.COMPANY_NAME}</span></span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

function AlertEditor({ symbol, price, alert, onClose }) {
    const [target, setTarget] = useState(alert ? String(alert.target) : price ? String(Math.round(price * 1.05)) : "");
    const t = Number(target);
    const direction = price && t < price ? "below" : "above";
    const save = async () => { if (t > 0) { await addAlert(symbol, t, direction).catch(() => {}); onClose(); } };
    return (
        <div className="absolute right-3 top-12 z-20 w-64 rounded-xl border border-line bg-surface shadow-pop p-3.5 animate-fadeUp" onClick={(e) => e.stopPropagation()}>
            <div className="text-sm font-medium mb-2">Alert me when {symbol} goes</div>
            <div className="flex items-center gap-2">
                <span className={cx("text-xs font-semibold px-2 py-1 rounded-md", direction === "above" ? "bg-upsoft text-up" : "bg-downsoft text-down")}>{direction}</span>
                <label htmlFor={`alert-${symbol}`} className="sr-only">Target price</label>
                <div className="relative flex-1">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted text-sm">₹</span>
                    <input id={`alert-${symbol}`} type="number" min="0" step="0.05" value={target} onChange={(e) => setTarget(e.target.value)} autoFocus
                        onKeyDown={(e) => e.key === "Enter" && save()}
                        className="tnum h-9 w-full pl-6 pr-2 text-sm rounded-lg bg-sunken border border-transparent outline-none focus:border-accent/40" />
                </div>
            </div>
            <div className="text-xs text-muted mt-2">Now {inr(price)}. You'll get a pop-up while StockVoyager is open.</div>
            <div className="flex items-center gap-2 mt-3">
                <Button size="sm" onClick={save} disabled={!(t > 0)}>Set alert</Button>
                {alert && <Button size="sm" kind="quiet" onClick={async () => { await removeAlert(alert._id).catch(() => {}); onClose(); }}>Remove</Button>}
                <Button size="sm" kind="quiet" className="ml-auto" onClick={onClose}>Cancel</Button>
            </div>
        </div>
    );
}

function StockCard({ symbol, quote, hist, alert, onBuy, onRemove }) {
    const navigate = useNavigate();
    const [editing, setEditing] = useState(false);
    const name = companyName(symbol);
    return (
        <Card className="relative p-4 flex flex-col gap-3 group">
            <div className="flex items-start gap-2.5">
                <button type="button" onClick={() => navigate(`/dashboard/stockView/${symbol}`)} className="flex items-center gap-2.5 min-w-0 text-left">
                    <Logo text={name} size={32} />
                    <span className="min-w-0">
                        <span className="block font-semibold text-sm hover:text-accent">{symbol}</span>
                        <span className="block text-xs text-muted truncate max-w-[150px]">{name}</span>
                    </span>
                </button>
                <button type="button" aria-label={alert ? `Edit price alert for ${symbol}` : `Set price alert for ${symbol}`} onClick={() => setEditing((v) => !v)}
                    className={cx("ml-auto w-8 h-8 grid place-items-center rounded-full transition", alert && !alert.triggeredAt ? "text-gold bg-goldsoft" : "text-faint hover:text-ink hover:bg-sunken")}>
                    <FiBell />
                </button>
            </div>
            <div className="flex items-end justify-between gap-2">
                <div className="tnum">
                    <div className="text-[20px] font-medium tracking-[-0.02em]">{quote ? inr(quote.lastPrice) : <Skeleton className="w-24 h-6" />}</div>
                    <div className={cx("text-[13px] font-medium", tone(quote?.pChange))}>{quote ? `${quote.change > 0 ? "+" : quote.change < 0 ? "−" : ""}${Math.abs(quote.change ?? 0).toFixed(2)} (${pct(quote.pChange)})` : ""}</div>
                </div>
                {alert && (
                    <Pill kind={alert.triggeredAt ? "grey" : "gold"} className="normal-case tracking-normal text-[11px]">
                        {alert.triggeredAt ? "Hit " : ""}{alert.direction === "above" ? "↑" : "↓"} {inr(alert.target, { decimals: 0 })}
                    </Pill>
                )}
            </div>
            <Sparkline points={hist} width={240} height={44} fill className="w-full h-auto" />
            <div className="flex items-center gap-2">
                <Button size="sm" kind="primary" disabled={!quote} onClick={() => onBuy(symbol, quote.lastPrice)}>Buy</Button>
                <Button size="sm" kind="quiet" onClick={onRemove} className="ml-auto">Remove</Button>
            </div>
            {editing && <AlertEditor symbol={symbol} price={quote?.lastPrice} alert={alert} onClose={() => setEditing(false)} />}
        </Card>
    );
}

function ListTabs({ lists, active, setActive }) {
    const [adding, setAdding] = useState(false);
    const [name, setName] = useState("");
    const [menu, setMenu] = useState(false);
    const [renaming, setRenaming] = useState(false);
    const cur = lists.find((l) => l.id === active);

    const create = async () => {
        if (!name.trim()) return setAdding(false);
        const u = await createList(name.trim()).catch(() => null);
        setAdding(false); setName("");
        if (u) setActive(u.watchlists[u.watchlists.length - 1]._id);
    };
    const rename = async () => { if (name.trim()) await renameList(active, name.trim()).catch(() => {}); setRenaming(false); setName(""); };

    return (
        <div className="flex flex-wrap items-center gap-2">
            <Segmented options={lists.map((l) => ({ value: l.id, label: <>{l.name} <span className="text-muted tnum ml-0.5">{l.symbols.length}</span></> }))} value={active} onChange={setActive} />
            {adding || renaming ? (
                <span className="flex items-center gap-1.5">
                    <label htmlFor="wl-name" className="sr-only">List name</label>
                    <input id="wl-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={30}
                        onKeyDown={(e) => { if (e.key === "Enter") (adding ? create : rename)(); if (e.key === "Escape") { setAdding(false); setRenaming(false); } }}
                        placeholder={adding ? "e.g. Long term" : cur?.name} className="h-9 w-40 px-3 text-sm rounded-lg bg-surface border border-line outline-none focus:border-accent/40" />
                    <Button size="sm" onClick={adding ? create : rename} aria-label="Save list name"><FiCheck /></Button>
                    <Button size="sm" kind="quiet" onClick={() => { setAdding(false); setRenaming(false); }} aria-label="Cancel"><FiX /></Button>
                </span>
            ) : (
                <Button size="sm" kind="quiet" onClick={() => setAdding(true)}><FiPlus /> New list</Button>
            )}
            {active !== "default" && !renaming && !adding && (
                <span className="relative">
                    <Button size="sm" kind="quiet" aria-label="List options" onClick={() => setMenu((v) => !v)}><FiMoreHorizontal /></Button>
                    {menu && (
                        <div className="absolute z-30 mt-1 w-40 rounded-xl border border-line bg-surface shadow-pop p-1 animate-fadeUp">
                            <button type="button" className="w-full text-left text-sm px-3 py-2 rounded-lg hover:bg-sunken" onClick={() => { setMenu(false); setName(cur?.name || ""); setRenaming(true); }}>Rename</button>
                            <button type="button" className="w-full text-left text-sm px-3 py-2 rounded-lg hover:bg-downsoft text-down" onClick={async () => { setMenu(false); await deleteList(active).catch(() => {}); setActive("default"); }}>Delete list</button>
                        </div>
                    )}
                </span>
            )}
        </div>
    );
}

export default function WatchList() {
    const { user } = useSelector((s) => s.profile);
    const [active, setActive] = useState("default");
    const { openBuy, modals } = useTradeModals();

    const lists = useMemo(() => [
        { id: "default", name: "My list", symbols: user?.watchList || [] },
        ...(user?.watchlists || []).map((l) => ({ id: l._id, name: l.name, symbols: l.symbols })),
    ], [user]);
    const list = lists.find((l) => l.id === active) || lists[0];
    useEffect(() => { if (!lists.some((l) => l.id === active)) setActive("default"); }, [lists, active]);

    const symbols = list.symbols;
    const popular = POPULAR.filter((s) => !symbols.includes(s)).slice(0, 6);
    const { quotes, updatedAt } = useQuotes([...symbols, ...popular], { poll: 60_000 });
    const hist = useHistory(symbols, "1M");
    const alerts = Object.fromEntries((user?.priceAlerts || []).map((a) => [a.symbol, a]));

    return (
        <Page>
            <PageHeader
                title="Watchlist"
                subtitle={updatedAt ? `Live prices · updated ${new Date(updatedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })} · refreshes every minute` : "Live prices refresh every minute"}
                right={<AddStock exclude={symbols} onAdd={(s) => addToList(list.id, s).catch(() => {})} />}
            />
            <ListTabs lists={lists} active={list.id} setActive={setActive} />

            {symbols.length === 0 ? (
                <Card>
                    <Empty icon={<CiStopwatch />} title={`${list.name} is empty`}>
                        Track stocks without buying them. Search above, or tap a popular stock below to add it.
                    </Empty>
                </Card>
            ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {symbols.map((s) => (
                        <StockCard key={s} symbol={s} quote={quotes[s]} hist={hist[s]} alert={alerts[s]}
                            onBuy={openBuy} onRemove={() => removeFromList(list.id, s).catch(() => {})} />
                    ))}
                </div>
            )}

            {popular.length > 0 && (
                <Card className="p-5">
                    <div className="text-[15px] font-semibold mb-3">Popular with learners</div>
                    <div className="flex flex-wrap gap-2">
                        {popular.map((s) => (
                            <button key={s} type="button" onClick={() => addToList(list.id, s).catch(() => {})}
                                className="h-9 pl-2 pr-3 rounded-full border border-line bg-surface hover:border-accent/40 hover:bg-soft/40 transition flex items-center gap-2 text-sm">
                                <FiPlus className="text-accent" />
                                <span className="font-medium">{s}</span>
                                {quotes[s] && <span className={cx("tnum text-xs", tone(quotes[s].pChange))}>{pct(quotes[s].pChange)}</span>}
                            </button>
                        ))}
                    </div>
                </Card>
            )}
            {modals}
        </Page>
    );
}
