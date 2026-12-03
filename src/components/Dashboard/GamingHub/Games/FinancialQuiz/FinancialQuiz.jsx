// Financial Quiz (Q1–Q6): topics, progress, timer + 50:50, instant feedback with explanation,
// results with review, save questions for revision.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { FiStar, FiCheck, FiX } from "react-icons/fi";
import { Questionnaire } from "../../../../../data/Quiz_Questions";
import { addCredits, toggleSavedQuestion } from "../../../../../api/me";
import { GameShell, TimerRing, ResultCard } from "../../GameShell";
import { Card, Button, Progress, Pill, cx } from "../../../../ui";

const SECONDS = 20;
const ROUND = 10;

function topicOf(q) {
    const t = q.question;
    if (/india|sebi|nse|bse|nifty|sensex|rbi|nsdl|ccil|slb|f&o|stockbroker|appellate|stock exchange/i.test(t)) return "Indian markets";
    if (/diversif|risk|allocation|index fund|buy-and-hold|dollar-cost|rule of 72|compound|research|liability matching|time value|invest/i.test(t)) return "Investing basics";
    return "Personal finance";
}
const QUESTIONS = Questionnaire.map((q) => ({ ...q, topic: topicOf(q) }));
const TOPICS = ["All topics", "Investing basics", "Indian markets", "Personal finance"];
const clean = (s) => s.replace(/^The correct answer is [A-D]\.\s*/i, "");

function shuffle(a) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

export default function FinancialQuiz() {
    const { user } = useSelector((s) => s.profile);
    const saved = user?.savedQuestions || [];
    const [stage, setStage] = useState("setup"); // setup | play | done
    const [topic, setTopic] = useState("All topics");
    const [deck, setDeck] = useState([]);
    const [idx, setIdx] = useState(0);
    const [picked, setPicked] = useState(null);
    const [answers, setAnswers] = useState([]);
    const [left, setLeft] = useState(SECONDS);
    const [fifty, setFifty] = useState(null); // hidden options for current q
    const [fiftyUsed, setFiftyUsed] = useState(false);
    const [earned, setEarned] = useState(0);
    const timer = useRef(null);

    const pool = useMemo(() => (topic === "Saved for revision" ? QUESTIONS.filter((q) => saved.includes(q.id)) : topic === "All topics" ? QUESTIONS : QUESTIONS.filter((q) => q.topic === topic)), [topic, saved]);
    const q = deck[idx];

    const start = () => {
        setDeck(shuffle(pool).slice(0, ROUND));
        setIdx(0); setPicked(null); setAnswers([]); setFifty(null); setFiftyUsed(false); setLeft(SECONDS); setEarned(0);
        setStage("play");
    };

    const answer = (opt) => {
        if (picked) return;
        clearInterval(timer.current);
        setPicked(opt || "timeout");
        setAnswers((a) => [...a, { q, picked: opt, correct: opt === q.correctAnswer }]);
    };

    useEffect(() => {
        if (stage !== "play" || picked) return;
        setLeft(SECONDS);
        timer.current = setInterval(() => setLeft((s) => s - 1), 1000);
        return () => clearInterval(timer.current);
    }, [stage, idx, picked]);
    useEffect(() => { if (left <= 0 && stage === "play" && !picked) answer(null); }, [left]); // eslint-disable-line

    const next = async () => {
        if (idx + 1 < deck.length) { setIdx(idx + 1); setPicked(null); setFifty(null); return; }
        const score = answers.filter((a) => a.correct).length;
        setStage("done");
        setEarned(score);
        addCredits(score, "quiz").catch(() => {});
    };

    const applyFifty = () => {
        const wrong = shuffle(q.options.filter((o) => o.option !== q.correctAnswer)).slice(0, 2).map((o) => o.option);
        setFifty(wrong); setFiftyUsed(true);
    };

    if (stage === "setup") {
        const topics = saved.length ? [...TOPICS, "Saved for revision"] : TOPICS;
        return (
            <GameShell title="Financial Quiz" subtitle="Ten questions. Learn why each answer is right.">
                <Card className="p-6 md:p-8 max-w-[720px] w-full mx-auto">
                    <div className="label mb-3">Pick a topic</div>
                    <div className="grid sm:grid-cols-2 gap-2.5">
                        {topics.map((t) => {
                            const n = t === "Saved for revision" ? saved.length : t === "All topics" ? QUESTIONS.length : QUESTIONS.filter((x) => x.topic === t).length;
                            return (
                                <button key={t} type="button" onClick={() => setTopic(t)}
                                    className={cx("text-left rounded-xl border p-4 transition", topic === t ? "border-accent/50 bg-soft/60" : "border-line hover:border-accent/30")}>
                                    <div className="font-medium flex items-center gap-2">{t === "Saved for revision" && <FiStar className="text-gold" />}{t}</div>
                                    <div className="text-xs text-muted mt-0.5 tnum">{n} questions</div>
                                </button>
                            );
                        })}
                    </div>
                    <ul className="text-sm text-muted mt-6 space-y-1.5">
                        <li>• {Math.min(ROUND, pool.length)} questions, {SECONDS} seconds each</li>
                        <li>• One 50 : 50 lifeline per quiz</li>
                        <li>• Earn 1 credit per correct answer</li>
                    </ul>
                    <Button size="lg" className="mt-6 w-full sm:w-auto" disabled={!pool.length} onClick={start}>Start quiz</Button>
                </Card>
            </GameShell>
        );
    }

    if (stage === "done") {
        const score = answers.filter((a) => a.correct).length;
        const missed = answers.filter((a) => !a.correct);
        return (
            <GameShell title="Financial Quiz">
                <ResultCard heading="Your score" big={`${score} / ${answers.length}`} sub={score >= 8 ? "Excellent. You know your stuff." : score >= 5 ? "Good work. Review the ones you missed." : "Keep going. Every explanation below is worth a read."}
                    credits={earned} onAgain={() => setStage("setup")}>
                    {missed.length > 0 && (
                        <div>
                            <div className="label mb-2">Review · {missed.length} missed</div>
                            <div className="flex flex-col gap-2.5">
                                {missed.map(({ q: m, picked: p }) => (
                                    <div key={m.id} className="rounded-xl border border-line p-4">
                                        <div className="flex gap-3">
                                            <div className="font-medium text-sm flex-1">{m.question}</div>
                                            <button type="button" aria-label={saved.includes(m.id) ? "Remove from revision" : "Save for revision"} onClick={() => toggleSavedQuestion(m.id).catch(() => {})}
                                                className={cx("shrink-0", saved.includes(m.id) ? "text-gold" : "text-faint hover:text-gold")}><FiStar fill={saved.includes(m.id) ? "currentColor" : "none"} /></button>
                                        </div>
                                        {p && <div className="text-xs text-down mt-2">Your answer: {m.options.find((o) => o.option === p)?.text}</div>}
                                        {!p && <div className="text-xs text-down mt-2">Time ran out</div>}
                                        <div className="text-xs text-up mt-1">Correct: {m.options.find((o) => o.option === m.correctAnswer)?.text}</div>
                                        <div className="text-xs text-muted mt-2 leading-relaxed">{clean(m.explanation)}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </ResultCard>
            </GameShell>
        );
    }

    const score = answers.filter((a) => a.correct).length;
    const isSaved = saved.includes(q.id);
    return (
        <GameShell title="Financial Quiz" subtitle={topic}>
            <Card className="p-6 md:p-8 max-w-[760px] w-full mx-auto">
                <div className="flex items-center gap-4">
                    <div className="flex-1">
                        <div className="flex items-center justify-between text-sm mb-2">
                            <span className="text-muted">Question <b className="text-ink tnum">{idx + 1}</b> of {deck.length}</span>
                            <span className="text-muted tnum">Score <b className="text-ink">{score}</b></span>
                        </div>
                        <Progress value={((idx + (picked ? 1 : 0)) / deck.length) * 100} />
                    </div>
                    <TimerRing seconds={picked ? left : Math.max(0, left)} total={SECONDS} />
                </div>

                <div className="flex items-start gap-3 mt-7">
                    <h2 className="flex-1 text-[19px] md:text-[21px] font-medium tracking-[-0.02em] leading-snug">{q.question}</h2>
                    <button type="button" onClick={() => toggleSavedQuestion(q.id).catch(() => {})} aria-label={isSaved ? "Remove from revision" : "Save for revision"} title={isSaved ? "Saved for revision" : "Save for revision"}
                        className={cx("w-9 h-9 grid place-items-center rounded-full transition", isSaved ? "text-gold bg-goldsoft" : "text-faint hover:text-gold hover:bg-sunken")}>
                        <FiStar fill={isSaved ? "currentColor" : "none"} />
                    </button>
                </div>

                <div className="flex flex-col gap-2.5 mt-5">
                    {q.options.map((o) => {
                        const hidden = fifty?.includes(o.option);
                        const isCorrect = o.option === q.correctAnswer;
                        const isPicked = picked === o.option;
                        const state = !picked ? "idle" : isCorrect ? "correct" : isPicked ? "wrong" : "dim";
                        return (
                            <button key={o.option} type="button" disabled={!!picked || hidden} onClick={() => answer(o.option)}
                                className={cx("flex items-center gap-3 text-left rounded-xl border px-4 py-3.5 transition",
                                    hidden && "opacity-30 line-through",
                                    state === "idle" && "border-line hover:border-accent/40 hover:bg-soft/40",
                                    state === "correct" && "border-up/50 bg-upsoft",
                                    state === "wrong" && "border-down/50 bg-downsoft",
                                    state === "dim" && "border-line opacity-60")}>
                                <span className={cx("w-7 h-7 shrink-0 rounded-lg grid place-items-center text-xs font-semibold",
                                    state === "correct" ? "bg-up text-white" : state === "wrong" ? "bg-down text-white" : "bg-sunken text-muted")}>
                                    {state === "correct" ? <FiCheck /> : state === "wrong" ? <FiX /> : o.option}
                                </span>
                                <span className="text-[15px]">{o.text}</span>
                            </button>
                        );
                    })}
                </div>

                {picked && (
                    <div className="mt-5 rounded-xl bg-soft px-4 py-3.5 animate-fadeUp">
                        <div className="text-sm font-medium text-accent mb-1">
                            {picked === q.correctAnswer ? "Correct." : picked === "timeout" ? `Time's up. The answer is ${q.correctAnswer}.` : `Not quite. The answer is ${q.correctAnswer}.`}
                        </div>
                        <div className="text-sm text-ink/80 leading-relaxed">{clean(q.explanation)}</div>
                    </div>
                )}

                <div className="flex items-center gap-2 mt-6">
                    <Button kind="ghost" size="sm" disabled={fiftyUsed || !!picked} onClick={applyFifty}>50 : 50 {fiftyUsed && <Pill kind="grey" className="ml-1">used</Pill>}</Button>
                    {picked && <Button className="ml-auto" onClick={next}>{idx + 1 < deck.length ? "Next question →" : "See results"}</Button>}
                </div>
            </Card>
        </GameShell>
    );
}
