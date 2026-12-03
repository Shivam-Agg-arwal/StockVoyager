// IPO simulator: apply to real NSE IPOs with virtual money, see the allotment lottery and listing-day result.
import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { FiX } from "react-icons/fi";
import { getIpos, applyIpo, withdrawIpo, useOrders } from "../../../api/trade";
import { refreshUser } from "../../../api/me";
import { useQuotes } from "../../../api/market";
import { Card, CardHead, Pill, Button, Logo, Skeleton, Empty, Progress, cx } from "../../ui";
import { inr, pct, tone } from "../../../utils/format";

const day = (d) => (d ? new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—");
const band = (r) => (r.low && r.high && r.low !== r.high ? `${inr(r.low, { decimals: 0 })}–${inr(r.high, { decimals: 0 })}` : inr(r.high || r.issuePrice || 0, { decimals: 0 }));
const subText = (x) => (x == null ? "Not yet" : `${x < 10 ? x.toFixed(2) : x.toFixed(1)}×`);

const STATUS = {
    applied: ["Applied · money blocked", "blue"],
    allotted: ["Allotted", "up"],
    not_allotted: ["Not allotted · refunded", "grey"],
    listed: ["Listed · in your portfolio", "up"],
};

function ApplyDialog({ ipo, onClose, onDone }) {
    const { user } = useSelector((s) => s.profile);
    const { blocked } = useOrders();
    const [lots, setLots] = useState(1);
    const [busy, setBusy] = useState(false);
    const free = Math.max(0, (user?.walletBalance || 0) - (blocked || 0));
    const amount = lots * ipo.lotValue;
    const canAfford = Math.min(ipo.maxLots, Math.floor(free / ipo.lotValue));
    const chance = ipo.subscription > 1 ? 1 / ipo.subscription : 1;

    useEffect(() => {
        const esc = (e) => e.key === "Escape" && onClose();
        document.addEventListener("keydown", esc);
        return () => document.removeEventListener("keydown", esc);
    }, [onClose]);

    const submit = async () => {
        setBusy(true);
        try { await applyIpo(ipo.symbol, lots); await refreshUser(); onDone(); } catch (e) { setBusy(false); }
    };

    return (
        <div className="fixed inset-0 z-[1000] grid place-items-center overflow-auto bg-[#0a1628]/30 backdrop-blur-sm p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div role="dialog" aria-modal="true" aria-label={`Apply for ${ipo.company}`} className="w-full max-w-[420px] rounded-2xl border border-line bg-surface shadow-pop p-6 animate-fadeUp">
                <div className="flex items-start gap-3 mb-4">
                    <Logo text={ipo.company} size={40} />
                    <div className="min-w-0 flex-1">
                        <div className="label">Apply for IPO</div>
                        <div className="font-semibold leading-tight">{ipo.company}</div>
                        <div className="text-xs text-muted">Price band {band(ipo)} · closes {day(ipo.end)}</div>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-sunken"><FiX /></button>
                </div>

                <div className="flex items-center justify-between py-2 text-sm">
                    <span className="text-muted">Lots <span className="text-xs">({ipo.lotSize} shares each)</span></span>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={() => setLots(Math.max(1, lots - 1))} aria-label="One lot less" className="w-9 h-9 rounded-lg border border-line hover:bg-sunken">−</button>
                        <span className="tnum w-8 text-center font-semibold" aria-live="polite">{lots}</span>
                        <button type="button" onClick={() => setLots(Math.min(Math.max(1, canAfford), lots + 1))} aria-label="One lot more" className="w-9 h-9 rounded-lg border border-line hover:bg-sunken">+</button>
                    </div>
                </div>
                <div className="flex items-center justify-between py-2 text-sm"><span className="text-muted">Bid price (cut-off)</span><span className="tnum">{inr(ipo.high)}</span></div>
                <div className="flex items-center justify-between py-2 text-sm border-t border-line mt-1"><span className="text-muted">Money blocked now</span><span className="tnum font-semibold">{inr(amount)}</span></div>
                <div className="flex items-center justify-between py-2 text-sm"><span className="text-muted">Free cash</span><span className="tnum">{inr(free)}</span></div>

                <div className="rounded-xl bg-sunken/70 px-3 py-2.5 text-[13px] leading-snug mt-2">
                    {ipo.subscription > 1 ? (
                        <>It's <b>{subText(ipo.subscription)} subscribed</b> so far. Retail applicants who get shares get just <b>1 lot</b>, picked by lottery. Your chance right now: about <b>{Math.max(0.1, chance * 100).toFixed(chance < 0.1 ? 1 : 0)}%</b>. Applying for more lots doesn't raise it.</>
                    ) : (
                        <>It's {ipo.subscription == null ? "not reporting subscription yet" : <b>{subText(ipo.subscription)} subscribed</b>}. If it stays under 1×, everyone gets all the lots they applied for.</>
                    )}
                    <div className="text-muted mt-1">Unused money comes back after allotment. Shares reach your portfolio on listing day.</div>
                </div>

                <div className="flex gap-2 mt-5">
                    <Button kind="ghost" className="flex-1" onClick={onClose}>Cancel</Button>
                    <Button kind="primary" className="flex-1" disabled={busy || canAfford < 1} onClick={submit}>{busy ? "Applying…" : canAfford < 1 ? "Not enough cash" : "Apply"}</Button>
                </div>
                <p className="text-[11px] text-muted text-center mt-3">Virtual money. Real NSE IPO data, simulated allotment.</p>
            </div>
        </div>
    );
}

export default function IpoPanel() {
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [err, setErr] = useState(false);
    const [applying, setApplying] = useState(null);
    const load = useCallback(() => getIpos().then((d) => { setData(d); setErr(false); }).catch(() => setErr(true)), []);
    useEffect(() => { load(); }, [load]);
    const recentSyms = (data?.recent || []).filter((r) => r.status === "listed").map((r) => r.symbol);
    const { quotes } = useQuotes(recentSyms);

    if (err) return <Card><Empty title="Couldn't load IPOs">NSE didn't answer. Try again in a minute.</Empty></Card>;
    if (!data) return <Card className="p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 my-2" />)}</Card>;

    const mine = new Map(data.mine.map((a) => [a.symbol, a]));
    const withdraw = async (id) => { try { await withdrawIpo(id); await refreshUser(); load(); } catch (e) { /* toast shown */ } };

    return (
        <div className="flex flex-col gap-4">
            <Card className="p-4 md:p-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px]">
                    {[["1", "Apply while it's open", "Pick lots at the cut-off price. The money is blocked."], ["2", "Allotment lottery", "After it closes. Oversubscribed? Only some applicants get 1 lot."], ["3", "Listing day", "Shares arrive in your portfolio. Hold or sell."]].map(([n, t, d]) => (
                        <div key={n} className="flex gap-3">
                            <span className="w-7 h-7 shrink-0 rounded-full bg-soft text-accent grid place-items-center text-xs font-semibold">{n}</span>
                            <div><div className="font-semibold text-sm">{t}</div><div className="text-muted leading-snug">{d}</div></div>
                        </div>
                    ))}
                </div>
            </Card>

            {data.mine.length > 0 && (
                <Card className="p-4 md:p-5">
                    <CardHead title="Your applications" />
                    <ul className="divide-y divide-line">
                        {data.mine.map((a) => {
                            const [label, kind] = STATUS[a.status] || [a.status, "grey"];
                            const open = (data.current || []).some((c) => c.symbol === a.symbol);
                            return (
                                <li key={a._id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                        <Logo text={a.company} size={32} />
                                        <div className="min-w-0">
                                            <div className="font-semibold text-sm truncate">{a.company}</div>
                                            <div className="text-xs text-muted tnum">
                                                {a.lots} lot{a.lots > 1 ? "s" : ""} · {inr(a.amount)}
                                                {a.status === "allotted" || a.status === "listed" ? ` · got ${a.allottedShares} shares` : ""}
                                                {a.subscriptionAtClose ? ` · closed ${subText(a.subscriptionAtClose)}` : ""}
                                            </div>
                                        </div>
                                    </div>
                                    <Pill kind={kind}>{label}</Pill>
                                    {a.status === "applied" && open && <Button kind="ghost" size="sm" onClick={() => withdraw(a._id)}>Withdraw</Button>}
                                    {a.status === "listed" && <Button kind="ghost" size="sm" onClick={() => navigate(`/dashboard/stockView/${a.symbol}`)}>View</Button>}
                                </li>
                            );
                        })}
                    </ul>
                </Card>
            )}

            <Card className="p-4 md:p-5">
                <CardHead title="Open now" right={<span className="text-xs text-muted">Mainboard IPOs on NSE</span>} />
                {data.current.length === 0 ? <p className="text-sm text-muted py-3">No IPO is open today. Check the ones coming soon.</p> : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {data.current.map((r) => {
                            const applied = mine.get(r.symbol);
                            const x = r.subscription;
                            return (
                                <div key={r.symbol} className="rounded-xl border border-line p-4 flex flex-col gap-3">
                                    <div className="flex items-start gap-3">
                                        <Logo text={r.company} size={36} />
                                        <div className="min-w-0 flex-1">
                                            <div className="font-semibold text-sm leading-tight">{r.company}</div>
                                            <div className="text-xs text-muted">{r.symbol} · closes {day(r.end)}</div>
                                        </div>
                                    </div>
                                    <dl className="grid grid-cols-3 gap-2 text-[12px]">
                                        <div><dt className="text-muted">Price band</dt><dd className="tnum font-medium text-[13px]">{band(r)}</dd></div>
                                        <div><dt className="text-muted">Lot</dt><dd className="tnum font-medium text-[13px]">{r.lotSize} shares</dd></div>
                                        <div><dt className="text-muted">Min. amount</dt><dd className="tnum font-medium text-[13px]">{inr(r.lotValue, { decimals: 0 })}</dd></div>
                                    </dl>
                                    <div>
                                        <div className="flex justify-between text-[12px] mb-1"><span className="text-muted">Subscribed</span><span className="tnum font-medium">{subText(x)}</span></div>
                                        <Progress value={x >= 1 ? 100 : (x || 0) * 100} barClass={x >= 1 ? "bg-up" : "bg-accent"} />
                                    </div>
                                    {applied
                                        ? <Pill kind="blue" className="self-start">You applied · {applied.lots} lot{applied.lots > 1 ? "s" : ""}</Pill>
                                        : <Button kind="primary" size="sm" className="self-start" onClick={() => setApplying(r)}>Apply</Button>}
                                </div>
                            );
                        })}
                    </div>
                )}
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Card className="p-4 md:p-5">
                    <CardHead title="Coming soon" />
                    {data.upcoming.length === 0 ? <p className="text-sm text-muted py-2">Nothing announced yet.</p> : (
                        <ul className="divide-y divide-line">
                            {data.upcoming.map((r) => (
                                <li key={r.symbol} className="py-2.5 flex items-center gap-3">
                                    <Logo text={r.company} size={30} />
                                    <div className="min-w-0 flex-1"><div className="text-sm font-medium truncate">{r.company}</div><div className="text-xs text-muted tnum">{band(r)} · lot {r.lotSize}</div></div>
                                    <span className="text-xs text-muted text-right tnum">Opens {day(r.start)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>
                <Card className="p-4 md:p-5">
                    <CardHead title="Recently listed" right={<span className="text-xs text-muted">vs issue price</span>} />
                    <ul className="divide-y divide-line">
                        {data.recent.filter((r) => r.status === "listed").slice(0, 8).map((r) => {
                            const q = quotes[r.symbol]?.lastPrice;
                            const gain = q && r.issuePrice ? ((q - r.issuePrice) / r.issuePrice) * 100 : null;
                            return (
                                <li key={r.symbol}>
                                    <button type="button" disabled={!q} onClick={() => navigate(`/dashboard/stockView/${r.symbol}`)} className="w-full py-2.5 flex items-center gap-3 text-left disabled:cursor-default enabled:hover:bg-soft/40 rounded-lg px-1">
                                        <Logo text={r.company} size={30} />
                                        <div className="min-w-0 flex-1"><div className="text-sm font-medium truncate">{r.company}</div><div className="text-xs text-muted tnum">Issue {inr(r.issuePrice || 0, { decimals: 0 })} · listed {day(r.listingDate)}</div></div>
                                        <div className="text-right tnum">
                                            <div className="text-sm font-medium">{q ? inr(q) : "—"}</div>
                                            <div className={cx("text-xs font-medium", tone(gain))}>{gain != null ? pct(gain) : ""}</div>
                                        </div>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </Card>
            </div>
            {applying && <ApplyDialog ipo={applying} onClose={() => setApplying(null)} onDone={() => { setApplying(null); load(); }} />}
        </div>
    );
}
