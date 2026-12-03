// Dashboard home (W1–W6). Virtual money first: net worth, cash, invested, credits.
import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import axios from "axios";
import toast from "react-hot-toast";
import { MdOutlineShowChart, MdOutlineCalculate } from "react-icons/md";
import { GiGamepad } from "react-icons/gi";
import { CiStopwatch } from "react-icons/ci";
import { FiSearch, FiTrash2, FiCheck } from "react-icons/fi";
import usePortfolio from "./usePortfolio";
import { levelOf } from "./levels";
import { useMarket } from "../../api/market";
import { saveUser, claimMission } from "../../api/me";
import { useOrders } from "../../api/trade";
import Goals from "./Goals";
import { transactionEndpoints } from "../../api/api";
import { inr, pct, tone, shortDate } from "../../utils/format";
import { companyName } from "../../utils/stocks";
import { Page, Card, CardHead, Label, Pill, Segmented, Sparkline, Progress, Logo, Button, Empty, Skeleton, Pager, cx } from "../ui";

function Hero({ totals, loading, graph }) {
    const series = graph.map((g) => [new Date(g.time).getTime(), g.curr_value]);
    return (
        <div className="relative overflow-hidden rounded-2xl p-6 text-white bg-[radial-gradient(120%_140%_at_0%_0%,#2a8bff_0%,#006BED_45%,#0052c2_100%)] shadow-[0_18px_40px_-20px_rgba(0,90,220,.65)]">
            <div className="text-[11px] tracking-[0.14em] uppercase text-white/70 font-medium">Net worth · virtual money</div>
            <div className="tnum text-[34px] md:text-[40px] leading-tight font-medium tracking-[-0.035em] mt-1">
                {loading ? <span className="inline-block w-48 h-9 rounded-md bg-white/20 animate-pulse align-middle" /> : inr(totals.netWorth)}
            </div>
            <div className="flex flex-wrap items-end justify-between gap-3 mt-2">
                <div className="text-sm text-white/85">
                    Today{" "}
                    <span className="tnum font-medium text-white">
                        {loading ? "…" : `${inr(totals.day, { sign: true })} (${pct(totals.dayPct ?? 0)})`}
                    </span>
                </div>
                {series.length >= 2 ? (
                    <div className="text-right">
                        <Sparkline points={series} width={150} height={40} stroke="#fff" fill />
                        <div className="text-[11px] text-white/60 mt-0.5">Holdings value, last {series.length} readings</div>
                    </div>
                ) : (
                    <div className="text-[11px] text-white/60 max-w-[200px] text-right">Your value chart starts after your first trade.</div>
                )}
            </div>
        </div>
    );
}

function CashCard({ totals, loading }) {
    const { blocked } = useOrders();
    const held = (blocked || 0) + (totals.ipoBlocked || 0);
    return (
        <Card className="p-5 flex flex-col justify-between gap-4">
            <div>
                <Label>Virtual wallet</Label>
                <div className="tnum text-[26px] font-medium tracking-[-0.03em] mt-1">{inr(Math.max(0, totals.cash - (blocked || 0)))}</div>
                <div className="text-[13px] text-muted">Available to invest{held > 0 ? ` · ${inr(held, { decimals: 0 })} set aside for orders and IPOs` : ""}</div>
            </div>
            <div className="pt-3 border-t border-line flex justify-between gap-3">
                <div>
                    <Label>Invested</Label>
                    <div className="tnum text-[15px] font-medium mt-0.5">{inr(totals.invested)}</div>
                </div>
                <div className="text-right">
                    <Label>Holdings now</Label>
                    <div className="tnum text-[15px] font-medium mt-0.5">{loading ? <Skeleton className="w-20 h-4 ml-auto" /> : inr(totals.value ?? 0)}</div>
                </div>
            </div>
        </Card>
    );
}

function CreditsCard({ credits }) {
    const lv = levelOf(credits);
    const navigate = useNavigate();
    return (
        <Card className="p-5 flex flex-col justify-between gap-4">
            <div>
                <div className="flex items-center justify-between">
                    <Label>Credits</Label>
                    <Pill kind="gold">Lv {lv.level} · {lv.name}</Pill>
                </div>
                <div className="tnum text-[26px] font-medium tracking-[-0.03em] mt-1">{credits}</div>
                <div className="text-[13px] text-muted">{lv.next ? `${lv.toNext} to ${lv.next.name}` : "Top level reached"}</div>
            </div>
            <div>
                <Progress value={lv.progress} barClass="bg-gradient-to-r from-[#f5c84c] to-[#e0a800]" />
                <button type="button" onClick={() => navigate("/dashboard/gamingHub")} className="text-[13px] text-accent font-medium mt-3 hover:underline">Earn credits in Games →</button>
            </div>
        </Card>
    );
}

function QuickActions() {
    const navigate = useNavigate();
    const items = [
        { label: "Buy a stock", icon: <MdOutlineShowChart />, to: "/dashboard/tradeCenter", primary: true },
        { label: "Watchlist", icon: <CiStopwatch />, to: "/dashboard/watchlist" },
        { label: "Play & earn", icon: <GiGamepad />, to: "/dashboard/gamingHub" },
        { label: "SIP calculator", icon: <MdOutlineCalculate />, to: "/dashboard/investmentCalculator" },
    ];
    return (
        <div className="flex flex-wrap gap-2.5">
            {items.map((it) => (
                <Button key={it.label} kind={it.primary ? "primary" : "ghost"} onClick={() => navigate(it.to)}>
                    <span className="text-lg -ml-0.5">{it.icon}</span>{it.label}
                </Button>
            ))}
        </div>
    );
}

// Starter missions: finish one, claim +5 credits (the server checks it's really done).
function Missions({ user }) {
    const navigate = useNavigate();
    const claimed = user.missionsDone || [];
    const ach = user.achievements || [];
    const steps = [
        { id: "first_trade", done: (user.transactions || []).some((t) => t.orderType === "Buy"), label: "Buy your first stock", hint: "Try an index ETF like SETFNIF50", to: "/dashboard/tradeCenter" },
        { id: "watchlist", done: (user.watchList || []).length > 0 || (user.watchlists || []).some((l) => l.symbols.length), label: "Add a stock to a watchlist", hint: "Track it without buying", to: "/dashboard/watchlist" },
        { id: "first_game", done: ["quiz", "whoGetsMore", "wordSearch", "speedyMath"].some((g) => ach.includes(g)), label: "Play any game", hint: "Quiz, Speedy Math and more", to: "/dashboard/gamingHub" },
        { id: "set_goal", done: (user.goals || []).length > 0, label: "Set a money goal", hint: "Use the Money goals card below", to: null },
    ];
    const [busy, setBusy] = useState(null);
    const left = steps.filter((s) => !claimed.includes(s.id));
    if (!left.length) return null;
    const claim = async (id) => { setBusy(id); try { await claimMission(id); } catch (e) { /* toast shown */ } setBusy(null); };
    const doneCount = steps.length - left.length;
    return (
        <Card className="p-5">
            <CardHead title="Starter missions" right={<span className="text-[13px] text-muted tnum">{doneCount} of {steps.length} claimed · +5 credits each</span>} />
            <Progress value={(doneCount / steps.length) * 100} className="mb-4" />
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {steps.map((s) => {
                    const isClaimed = claimed.includes(s.id);
                    const ready = s.done && !isClaimed;
                    return (
                        <div key={s.id} className={cx("rounded-xl border p-3.5 flex gap-3 items-start", isClaimed ? "border-line bg-sunken/50" : ready ? "border-up/40 bg-upsoft/40" : "border-line")}>
                            <span className={cx("mt-0.5 w-5 h-5 rounded-full grid place-items-center shrink-0 text-[11px]", s.done ? "bg-up text-white" : "border border-faint")}>{s.done && <FiCheck />}</span>
                            <span className="min-w-0 flex-1">
                                <span className={cx("block text-sm font-medium", isClaimed ? "text-muted line-through" : "text-ink")}>{s.label}</span>
                                <span className="block text-xs text-muted mt-0.5">{s.hint}</span>
                                {ready && <Button kind="buy" size="sm" className="mt-2" disabled={busy === s.id} onClick={() => claim(s.id)}>Claim +5</Button>}
                                {!s.done && s.to && <button type="button" onClick={() => navigate(s.to)} className="text-xs text-accent font-medium mt-1.5 hover:underline">Go →</button>}
                            </span>
                        </div>
                    );
                })}
            </div>
        </Card>
    );
}

const TYPE_PILL = { Buy: "up", Sell: "down", Dividend: "gold", Bonus: "gold", Split: "gold", IPO: "blue", Refund: "grey" };

function Transactions({ user }) {
    const { token } = useSelector((s) => s.auth);
    const [filter, setFilter] = useState("All");
    const [q, setQ] = useState("");
    const [page, setPage] = useState(1);
    const [confirm, setConfirm] = useState(null);
    const PAGE = 8;

    const rows = useMemo(() => {
        const list = [...(user.transactions || [])].sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate));
        return list.filter((t) => (filter === "All" || (filter === "Other" ? !["Buy", "Sell"].includes(t.orderType) : t.orderType === filter)) && (!q || t.stockSymbol.includes(q.toUpperCase()) || companyName(t.stockSymbol).toUpperCase().includes(q.toUpperCase())));
    }, [user.transactions, filter, q]);
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    const view = rows.slice((page - 1) * PAGE, page * PAGE);

    const del = async (id) => {
        const t = toast.loading("Deleting transaction…");
        try {
            const fd = new FormData();
            fd.append("token", token);
            fd.append("transactionID", id);
            const res = await axios.post(transactionEndpoints.DELETE_TRANSACTION_API, fd);
            if (res.data.success) { saveUser(res.data.data); toast.success(res.data.toastMessage || "Deleted"); }
        } catch (e) {
            toast.error(e?.response?.data?.toastMessage || "Could not delete the transaction");
        }
        toast.dismiss(t);
        setConfirm(null);
    };

    return (
        <Card className="p-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Transactions</h2>
                <div className="flex items-center gap-2">
                    <label className="relative">
                        <span className="sr-only">Search transactions</span>
                        <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted text-sm" />
                        <input id="txn-search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search"
                            className="h-8 w-32 pl-8 pr-2 text-[13px] rounded-lg bg-sunken border border-transparent outline-none focus:border-accent/40 focus:bg-surface" />
                    </label>
                    <Segmented size="sm" options={["All", "Buy", "Sell", "Other"]} value={filter} onChange={(v) => { setFilter(v); setPage(1); }} />
                </div>
            </div>
            {rows.length === 0 ? (
                <Empty icon={<MdOutlineShowChart />} title={user.transactions?.length ? "Nothing matches" : "No trades yet"}>
                    {user.transactions?.length ? "Try a different search or filter." : "Your buys and sells will show up here with price, quantity and date."}
                </Empty>
            ) : (
                <>
                    <div className="overflow-x-auto -mx-1">
                        <table className="w-full text-sm min-w-[520px]">
                            <thead>
                                <tr className="text-left">
                                    {["Stock", "Type", "Qty", "Price", "Value", "Date", ""].map((h, i) => (
                                        <th key={i} className={cx("label font-medium pb-2 px-1", i >= 2 && i <= 4 && "text-right")}>{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {view.map((t) => (
                                    <tr key={t._id} className="border-t border-line group">
                                        <td className="py-2.5 px-1">
                                            <div className="flex items-center gap-2.5">
                                                <Logo text={companyName(t.stockSymbol)} size={28} />
                                                <div className="min-w-0">
                                                    <div className="font-semibold">{t.stockSymbol}</div>
                                                    <div className="text-xs text-muted truncate max-w-[180px]">{companyName(t.stockSymbol)}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-1">
                                            <Pill kind={TYPE_PILL[t.orderType] || "grey"}>{t.orderType}</Pill>
                                            {t.note && <div className="text-[11px] text-muted mt-0.5 max-w-[200px] leading-snug">{t.note}</div>}
                                        </td>
                                        <td className="px-1 text-right tnum">{t.quantity || "—"}</td>
                                        <td className="px-1 text-right tnum">{t.price ? inr(t.price) : "—"}</td>
                                        <td className="px-1 text-right tnum font-medium">
                                            {t.tradeValue ? inr(t.tradeValue) : "—"}
                                            {t.charges > 0 && <div className="text-[11px] text-muted font-normal" title={(t.chargeItems || []).map((c) => `${c.label} ${inr(c.amount)}`).join("\n")}>{t.orderType === "Buy" ? "+" : "−"} {inr(t.charges)} charges</div>}
                                        </td>
                                        <td className="px-1 text-muted whitespace-nowrap">{shortDate(t.orderDate)}</td>
                                        <td className="px-1 text-right w-[90px]">
                                            {confirm === t._id ? (
                                                <span className="inline-flex gap-1">
                                                    <Button kind="sell" size="sm" className="!h-7 !px-2" onClick={() => del(t._id)}>Delete</Button>
                                                    <Button kind="quiet" size="sm" className="!h-7 !px-2" onClick={() => setConfirm(null)}>Keep</Button>
                                                </span>
                                            ) : (
                                                <button type="button" aria-label={`Delete ${t.stockSymbol} transaction`} onClick={() => setConfirm(t._id)}
                                                    className="text-faint hover:text-down opacity-0 group-hover:opacity-100 focus:opacity-100 transition p-1"><FiTrash2 /></button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="mt-3"><Pager page={page} pages={pages} onPage={setPage} /></div>
                </>
            )}
        </Card>
    );
}

function Movers() {
    const { data, loading, error } = useMarket();
    const [tab, setTab] = useState("Gainers");
    const navigate = useNavigate();
    const list = (tab === "Gainers" ? data?.gainers : data?.losers)?.slice(0, 6) || [];
    return (
        <Card className="p-5 min-w-0">
            <CardHead title="NIFTY 50 movers" right={<Segmented size="sm" options={["Gainers", "Losers"]} value={tab} onChange={setTab} />} />
            {loading && Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9 my-1.5" />)}
            {error && !data && <div className="text-sm text-muted py-6 text-center">Market data is unavailable right now.</div>}
            {list.map((r) => (
                <button key={r.symbol} type="button" onClick={() => navigate(`/dashboard/stockView/${r.symbol}`)}
                    className="w-full flex items-center gap-3 py-2.5 border-t border-line first:border-t-0 text-left hover:bg-soft/30 -mx-2 px-2 rounded-lg">
                    <Logo text={companyName(r.symbol)} size={28} />
                    <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold">{r.symbol}</div>
                        <div className="text-xs text-muted truncate">{companyName(r.symbol)}</div>
                    </div>
                    <div className="text-right tnum">
                        <div className="text-sm">{inr(r.lastPrice)}</div>
                        <div className={cx("text-xs font-medium", tone(r.pChange))}>{pct(r.pChange)}</div>
                    </div>
                </button>
            ))}
        </Card>
    );
}

export default function WalletTab() {
    const { totals, loading, user } = usePortfolio({ snapshot: true });
    if (!user) return null;
    const graph = (user.portfolioGraph || []).filter((g) => g && g.time).slice(-30);
    return (
        <Page>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-[22px] md:text-[26px] font-medium tracking-[-0.025em]">Hi, {user.firstName}</h1>
                    <p className="text-sm text-muted mt-0.5">Practice investing with ₹10 lakh of virtual money. Nothing here is real cash.</p>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr_1fr]">
                <Hero totals={totals} loading={loading} graph={graph} />
                <CashCard totals={totals} loading={loading} />
                <CreditsCard credits={user.credits ?? 10} />
            </div>

            <QuickActions />
            <Missions user={user} />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr] items-start">
                <Transactions user={user} />
                <div className="flex flex-col gap-4 min-w-0">
                    <Goals user={user} netWorth={totals.netWorth} loading={loading} />
                    <Movers />
                </div>
            </div>
        </Page>
    );
}
