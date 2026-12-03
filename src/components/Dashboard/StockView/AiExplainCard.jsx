// "In plain words": an AI summary of the stock from the data on this page. Made once a day per stock, shared by everyone.
import React, { useState } from "react";
import { FiTrendingUp, FiAlertTriangle, FiZap } from "react-icons/fi";
import { explainStock } from "../../../api/ai";
import { Card, CardHead, Pill, Button, Skeleton } from "../../ui";

export default function AiExplainCard({ symbol }) {
    const [state, setState] = useState({ status: "idle" });
    const load = async () => {
        setState({ status: "loading" });
        const r = await explainStock(symbol);
        setState(r.error ? { status: "error", ...r } : { status: "done", data: r });
    };
    return (
        <Card className="p-5 md:p-6">
            <CardHead title="In plain words" right={<Pill kind="blue"><FiZap /> AI</Pill>} />
            {state.status === "idle" && (
                <div className="flex flex-wrap items-center gap-3">
                    <p className="text-sm text-muted flex-1 min-w-[220px]">A short, beginner-friendly read of this stock: what the company does, what's going well and what to watch, from the results, shareholding and news on this page.</p>
                    <Button kind="primary" onClick={load}><FiZap /> Explain this stock</Button>
                </div>
            )}
            {state.status === "loading" && <div className="space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-20 mt-3" /></div>}
            {state.status === "error" && (
                <div className="rounded-xl bg-goldsoft text-gold px-3.5 py-3 text-sm flex flex-wrap items-center gap-3">
                    <span className="flex-1 min-w-[200px]">{state.error}</span>
                    {!["quota", "user_limit", "not_configured", "key"].includes(state.code) && <Button kind="ghost" size="sm" onClick={load}>Try again</Button>}
                </div>
            )}
            {state.status === "done" && (
                <>
                    <p className="text-[15px] leading-relaxed max-w-[70ch]">{state.data.about}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                        {[["Going well", state.data.strengths, <FiTrendingUp key="u" />, "text-up", "bg-upsoft/50"], ["Worth watching", state.data.watch, <FiAlertTriangle key="d" />, "text-down", "bg-downsoft/50"]].map(([title, items, icon, tone, bg]) => (
                            <div key={title} className={`rounded-xl p-4 ${bg}`}>
                                <div className={`text-sm font-semibold flex items-center gap-1.5 ${tone}`}>{icon}{title}</div>
                                <ul className="mt-2 space-y-2">
                                    {items.map((x) => <li key={x.title} className="text-sm"><b className="font-medium">{x.title}.</b> <span className="text-muted">{x.detail}</span></li>)}
                                </ul>
                            </div>
                        ))}
                    </div>
                    <p className="text-[11px] text-muted mt-3">Written by AI from NSE data and news. It can make mistakes. For learning only, not investment advice.</p>
                </>
            )}
        </Card>
    );
}
