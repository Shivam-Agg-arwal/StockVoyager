// Capital gains for this financial year: STCG, LTCG, the ₹1.25 lakh exemption and an estimated tax bill.
import React, { useState } from "react";
import { FiChevronDown } from "react-icons/fi";
import { useTax } from "../../api/trade";
import { Card, CardHead, Label, Pill, Progress, Skeleton, cx } from "../ui";
import { inr, tone } from "../../utils/format";

const short = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" });

export default function TaxCard() {
    const { data, loading } = useTax();
    const [open, setOpen] = useState(false);
    if (loading) return <Card className="p-5"><Skeleton className="h-28" /></Card>;
    if (!data) return null;
    const y = data.year;
    const r = data.rules;
    const nothing = y.trades === 0;
    return (
        <Card className="p-5 md:p-6 min-w-0">
            <CardHead title={`Tax on your gains · ${y.fy}`} right={<Pill kind="grey">Estimate</Pill>} />
            {nothing ? (
                <p className="text-sm text-muted">You haven't sold anything this financial year, so there's no capital gains tax yet. Tax applies only when you sell at a profit: 20% if you held for a year or less (STCG), 12.5% after that (LTCG), with the first ₹1.25 lakh of long-term gains each year tax-free.</p>
            ) : (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div><Label>Short-term (STCG)</Label><div className={cx("tnum text-lg font-medium mt-1", tone(y.stcg))}>{inr(y.stcg, { sign: true })}</div><div className="text-xs text-muted">held ≤ 12 months · {r.stcgRate * 100}%</div></div>
                        <div><Label>Long-term (LTCG)</Label><div className={cx("tnum text-lg font-medium mt-1", tone(y.ltcg))}>{inr(y.ltcg, { sign: true })}</div><div className="text-xs text-muted">held &gt; 12 months · {r.ltcgRate * 100}%</div></div>
                        <div><Label>Estimated tax</Label><div className="tnum text-lg font-medium mt-1">{inr(y.totalTax)}</div><div className="text-xs text-muted">incl. 4% cess</div></div>
                        <div><Label>Tax-free LTCG left</Label><div className="tnum text-lg font-medium mt-1">{inr(y.exemptLeft, { decimals: 0 })}</div><div className="text-xs text-muted">of ₹1.25 lakh this year</div></div>
                    </div>
                    <Progress value={(y.exemptUsed / r.ltcgExempt) * 100} className="mt-4" barClass="bg-up" />
                    <div className="text-xs text-muted mt-1.5">{inr(y.exemptUsed, { decimals: 0 })} of your ₹1.25 lakh long-term exemption used</div>
                    {y.carryForwardLoss > 0 && <p className="text-xs text-muted mt-2">{inr(y.carryForwardLoss, { decimals: 0 })} of losses can be carried forward to cut future gains (for up to 8 years).</p>}
                    {y.otherGains !== 0 && <p className="text-xs text-muted mt-2">Gold, silver, international ETFs and US stocks ({inr(y.otherGains, { sign: true })}) are taxed differently, at your income slab unless held long enough, so they aren't in this estimate.</p>}
                    <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-4 text-sm text-accent font-medium flex items-center gap-1">
                        {open ? "Hide" : "Show"} sales this year ({y.trades}) <FiChevronDown className={cx("transition-transform", open && "rotate-180")} />
                    </button>
                    {open && (
                        <div className="overflow-x-auto mt-2">
                            <table className="w-full text-sm min-w-[520px]">
                                <thead><tr>{["Stock", "Qty", "Bought", "Sold", "Type", "Gain"].map((h, i) => <th key={h} className={cx("label font-medium py-2 px-2 text-left", (i === 1 || i === 5) && "text-right")}>{h}</th>)}</tr></thead>
                                <tbody>
                                    {data.realised.map((e, i) => (
                                        <tr key={i} className="border-t border-line">
                                            <td className="py-2 px-2 font-medium">{e.symbol}</td>
                                            <td className="px-2 text-right tnum">{Math.round(e.qty * 100) / 100}</td>
                                            <td className="px-2 text-muted">{short(e.buyDate)}</td>
                                            <td className="px-2 text-muted">{short(e.sellDate)}</td>
                                            <td className="px-2">{e.category !== "equity" ? <Pill kind="grey">Other</Pill> : <Pill kind={e.term === "long" ? "up" : "gold"}>{e.term === "long" ? "LTCG" : "STCG"}</Pill>}</td>
                                            <td className={cx("px-2 text-right tnum font-medium", tone(e.gain))}>{inr(e.gain, { sign: true })}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}
            <p className="text-[11px] text-muted mt-4">Based on FY 2026-27 rules for listed shares and equity ETFs, oldest shares sold first. Brokerage counts as a cost; STT doesn't. A learning estimate, not tax advice.</p>
        </Card>
    );
}
