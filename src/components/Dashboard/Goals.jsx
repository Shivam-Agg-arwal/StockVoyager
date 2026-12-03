// Money goals: "₹15 lakh by Dec 2028" with progress from today's net worth.
import React, { useState } from "react";
import { FiPlus, FiTrash2, FiTarget } from "react-icons/fi";
import { addGoal, removeGoal } from "../../api/me";
import { Card, CardHead, Progress, Pill, Button } from "../ui";
import { inr, inrShort } from "../../utils/format";

const monthsBetween = (a, b) => Math.max(0, (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + (b.getDate() >= a.getDate() ? 0 : -1));
const monthText = (d) => new Date(d).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

export default function Goals({ user, netWorth, loading }) {
    const goals = user.goals || [];
    const [adding, setAdding] = useState(false);
    const [form, setForm] = useState({ name: "", target: "", by: "" });
    const [busy, setBusy] = useState(false);
    const minMonth = (() => { const d = new Date(); d.setMonth(d.getMonth() + 1); return d.toISOString().slice(0, 7); })();

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            // a month picker gives YYYY-MM; the goal is due at the end of that month
            const [y, m] = form.by.split("-").map(Number);
            await addGoal(form.name.trim(), Number(form.target), new Date(y, m, 0, 23, 59).toISOString());
            setForm({ name: "", target: "", by: "" });
            setAdding(false);
        } catch (err) { /* toast shown */ }
        setBusy(false);
    };

    return (
        <Card className="p-5 min-w-0">
            <CardHead title="Money goals" right={goals.length < 5 && !adding && <Button kind="quiet" size="sm" onClick={() => setAdding(true)}><FiPlus /> Add goal</Button>} />
            {goals.length === 0 && !adding && (
                <button type="button" onClick={() => setAdding(true)} className="w-full rounded-xl border border-dashed border-line p-4 text-left flex gap-3 items-center hover:border-accent/40 hover:bg-soft/30">
                    <span className="w-9 h-9 rounded-xl bg-soft text-accent grid place-items-center text-lg shrink-0"><FiTarget /></span>
                    <span>
                        <span className="block text-sm font-medium">Set a goal for your virtual money</span>
                        <span className="block text-xs text-muted">For example "₹15 lakh by Dec 2028". We'll show how fast it needs to grow.</span>
                    </span>
                </button>
            )}
            <ul className="flex flex-col gap-4">
                {goals.map((g) => {
                    const by = new Date(g.by);
                    const months = monthsBetween(new Date(), by);
                    const progress = netWorth ? Math.min(100, (netWorth / g.target) * 100) : 0;
                    const reached = netWorth >= g.target;
                    const late = !reached && by < new Date();
                    const monthly = !reached && months > 0 && netWorth > 0 ? (Math.pow(g.target / netWorth, 1 / months) - 1) * 100 : null;
                    return (
                        <li key={g._id} className="group">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="text-sm font-semibold truncate">{g.name}</div>
                                    <div className="text-xs text-muted tnum">{inrShort(g.target)} by {monthText(g.by)}</div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    {reached ? <Pill kind="up">Reached</Pill> : late ? <Pill kind="down">Missed</Pill> : <Pill kind="blue">{months} mo left</Pill>}
                                    <button type="button" aria-label={`Remove goal ${g.name}`} onClick={() => removeGoal(g._id).catch(() => {})} className="p-1 text-faint hover:text-down opacity-0 group-hover:opacity-100 focus:opacity-100"><FiTrash2 /></button>
                                </div>
                            </div>
                            <Progress value={loading ? 0 : progress} className="mt-2" barClass={reached ? "bg-up" : "bg-accent"} />
                            <div className="flex justify-between text-xs text-muted mt-1.5 tnum">
                                <span>{loading ? "…" : `${inr(netWorth, { decimals: 0 })} · ${progress.toFixed(0)}%`}</span>
                                {monthly != null && <span>Needs {monthly < 0.05 ? "<0.1" : monthly.toFixed(1)}% growth a month</span>}
                            </div>
                        </li>
                    );
                })}
            </ul>
            {adding && (
                <form onSubmit={submit} className="mt-3 grid grid-cols-1 sm:grid-cols-[1.3fr_1fr_1fr] gap-2 items-end">
                    <label className="text-xs text-muted">Goal
                        <input id="goal-name" required maxLength={40} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. First crore"
                            className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-sm text-ink outline-none focus:border-accent/40" />
                    </label>
                    <label className="text-xs text-muted">Target (₹)
                        <input id="goal-target" required type="number" min={1000} step={1000} inputMode="numeric" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} placeholder="1500000"
                            className="tnum mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-sm text-ink outline-none focus:border-accent/40" />
                    </label>
                    <label className="text-xs text-muted">By
                        <input id="goal-by" required type="month" min={minMonth} value={form.by} onChange={(e) => setForm({ ...form, by: e.target.value })}
                            className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-sm text-ink outline-none focus:border-accent/40" />
                    </label>
                    <div className="sm:col-span-3 flex gap-2 justify-end">
                        <Button kind="ghost" size="sm" onClick={() => setAdding(false)}>Cancel</Button>
                        <Button kind="primary" size="sm" type="submit" disabled={busy}>{busy ? "Saving…" : "Save goal"}</Button>
                    </div>
                </form>
            )}
        </Card>
    );
}
