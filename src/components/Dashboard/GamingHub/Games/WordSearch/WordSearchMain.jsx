// Word Search (WS1–WS6): opens straight on a puzzle, drag to select, word list with strike-through,
// definition on find, timer + hints, finish screen with best time and credits.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FiZap } from "react-icons/fi";
import { easyWords, mediumWords, hardWords } from "../../../../../data/stockWords";
import { addCredits } from "../../../../../api/me";
import { GameShell, ResultCard } from "../../GameShell";
import { Card, Button, Segmented, Pill, cx } from "../../../../ui";

const LEVELS = {
    Easy: { size: 8, count: 5, words: easyWords, dirs: [[0, 1], [1, 0]], reward: 2 },
    Medium: { size: 10, count: 6, words: mediumWords, dirs: [[0, 1], [1, 0], [1, 1]], reward: 3 },
    Hard: { size: 12, count: 7, words: hardWords, dirs: [[0, 1], [1, 0], [1, 1], [0, -1], [-1, 0], [-1, 1], [1, -1], [-1, -1]], reward: 4 },
};
const HUES = ["#006BED", "#1f9d7a", "#7a5af8", "#e0a800", "#e0464a", "#0096FF", "#d6457a"];
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function build(levelName) {
    const L = LEVELS[levelName];
    const pool = L.words.map((w) => ({ word: w.word.toUpperCase().replace(/[^A-Z]/g, ""), def: w.explanation }))
        .filter((w) => w.word.length >= 3 && w.word.length <= L.size);
    for (let attempt = 0; attempt < 30; attempt++) {
        const grid = Array.from({ length: L.size }, () => Array(L.size).fill(""));
        const chosen = [...pool].sort(() => Math.random() - 0.5);
        const placed = [];
        for (const w of chosen) {
            if (placed.length === L.count) break;
            let ok = false;
            for (let t = 0; t < 120 && !ok; t++) {
                const [dr, dc] = L.dirs[Math.floor(Math.random() * L.dirs.length)];
                const r0 = Math.floor(Math.random() * L.size), c0 = Math.floor(Math.random() * L.size);
                const rEnd = r0 + dr * (w.word.length - 1), cEnd = c0 + dc * (w.word.length - 1);
                if (rEnd < 0 || rEnd >= L.size || cEnd < 0 || cEnd >= L.size) continue;
                let fits = true;
                for (let i = 0; i < w.word.length; i++) { const ch = grid[r0 + dr * i][c0 + dc * i]; if (ch && ch !== w.word[i]) { fits = false; break; } }
                if (!fits) continue;
                const cells = [];
                for (let i = 0; i < w.word.length; i++) { grid[r0 + dr * i][c0 + dc * i] = w.word[i]; cells.push([r0 + dr * i, c0 + dc * i]); }
                placed.push({ ...w, cells });
                ok = true;
            }
        }
        if (placed.length === L.count) {
            for (let r = 0; r < L.size; r++) for (let c = 0; c < L.size; c++) if (!grid[r][c]) grid[r][c] = ABC[Math.floor(Math.random() * 26)];
            return { grid, words: placed };
        }
    }
    return build(levelName);
}

const key = (r, c) => `${r},${c}`;
function lineCells(a, b) {
    const dr = Math.sign(b[0] - a[0]), dc = Math.sign(b[1] - a[1]);
    const len = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    if (!(a[0] === b[0] || a[1] === b[1] || Math.abs(b[0] - a[0]) === Math.abs(b[1] - a[1]))) return [a];
    return Array.from({ length: len + 1 }, (_, i) => [a[0] + dr * i, a[1] + dc * i]);
}
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function WordSearchMain() {
    const [level, setLevel] = useState("Medium");
    const [game, setGame] = useState(() => build("Medium"));
    const [found, setFound] = useState([]); // words in order found
    const [drag, setDrag] = useState(null); // { start, end }
    const [secs, setSecs] = useState(0);
    const [hints, setHints] = useState(0);
    const [hintCell, setHintCell] = useState(null);
    const [lastFound, setLastFound] = useState(null);
    const [done, setDone] = useState(null);
    const gridRef = useRef(null);

    const L = LEVELS[level];
    const foundSet = useMemo(() => new Set(found), [found]);

    const newGame = useCallback((lv = level) => {
        setLevel(lv); setGame(build(lv)); setFound([]); setDrag(null); setSecs(0); setHints(0); setHintCell(null); setLastFound(null); setDone(null);
    }, [level]);

    useEffect(() => {
        if (done) return;
        const id = setInterval(() => setSecs((s) => s + 1), 1000);
        return () => clearInterval(id);
    }, [done, game]);

    // colour of each found cell
    const cellColor = useMemo(() => {
        const m = {};
        game.words.forEach((w, i) => { if (foundSet.has(w.word)) w.cells.forEach(([r, c]) => { m[key(r, c)] = HUES[i % HUES.length]; }); });
        return m;
    }, [game, foundSet]);
    const selecting = useMemo(() => new Set(drag ? lineCells(drag.start, drag.end).map(([r, c]) => key(r, c)) : []), [drag]);

    const cellAt = (e) => {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const r = el?.dataset?.r, c = el?.dataset?.c;
        return r != null ? [Number(r), Number(c)] : null;
    };
    const onDown = (e) => { const c = cellAt(e); if (c) { e.preventDefault(); setDrag({ start: c, end: c }); gridRef.current?.setPointerCapture?.(e.pointerId); } };
    const onMove = (e) => { if (!drag) return; const c = cellAt(e); if (c) setDrag((d) => ({ ...d, end: c })); };
    const onUp = () => {
        if (!drag) return;
        const cells = lineCells(drag.start, drag.end);
        const text = cells.map(([r, c]) => game.grid[r][c]).join("");
        const hit = game.words.find((w) => !foundSet.has(w.word) && (w.word === text || w.word === [...text].reverse().join("")) && w.cells.length === cells.length);
        if (hit) {
            const next = [...found, hit.word];
            setFound(next); setLastFound(hit); setHintCell(null);
            if (next.length === game.words.length) finish(next.length);
        }
        setDrag(null);
    };

    const finish = (n) => {
        const credits = Math.max(0, L.reward + (secs < 120 ? 1 : 0) - hints);
        let best = null;
        try {
            const k = `sv_ws_best_${level}`;
            const prev = Number(localStorage.getItem(k)) || null;
            best = prev && prev < secs ? prev : secs;
            localStorage.setItem(k, String(best));
        } catch (e) { /* ignore */ }
        setDone({ secs, credits, best, n });
        addCredits(credits, "wordSearch").catch(() => {});
    };

    const hint = () => {
        const w = game.words.find((x) => !foundSet.has(x.word));
        if (!w) return;
        setHints((h) => h + 1);
        setHintCell(key(...w.cells[0]));
    };

    if (done) {
        return (
            <GameShell title="Word Search">
                <ResultCard heading={`${level} puzzle solved`} big={fmtTime(done.secs)}
                    sub={done.best === done.secs ? "New best time!" : `Best: ${fmtTime(done.best)}`}
                    credits={done.credits} onAgain={() => newGame(level)} againLabel="Next puzzle">
                    <div className="grid sm:grid-cols-2 gap-2.5">
                        {game.words.map((w, i) => (
                            <div key={w.word} className="rounded-xl border border-line p-3">
                                <div className="text-sm font-semibold" style={{ color: HUES[i % HUES.length] }}>{w.word}</div>
                                <div className="text-xs text-muted mt-1 leading-relaxed line-clamp-3">{w.def}</div>
                            </div>
                        ))}
                    </div>
                </ResultCard>
            </GameShell>
        );
    }

    return (
        <GameShell title="Word Search" subtitle="Find the market terms. Drag across letters to select a word."
            right={<Segmented options={Object.keys(LEVELS)} value={level} onChange={(v) => newGame(v)} />}>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
                <Card className="p-4 md:p-6">
                    <div className="flex items-center justify-between mb-4 text-sm">
                        <span className="tnum text-muted">⏱ <b className="text-ink font-medium">{fmtTime(secs)}</b></span>
                        <Pill kind="blue">{found.length} / {game.words.length} found</Pill>
                    </div>
                    <div ref={gridRef} role="grid" aria-label="Letter grid" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}
                        className="grid gap-1 select-none touch-none mx-auto max-w-[560px]" style={{ gridTemplateColumns: `repeat(${L.size}, minmax(0, 1fr))` }}>
                        {game.grid.map((row, r) => row.map((ch, c) => {
                            const k = key(r, c), col = cellColor[k], sel = selecting.has(k), hinted = hintCell === k;
                            return (
                                <div key={k} data-r={r} data-c={c} role="gridcell"
                                    className={cx("aspect-square grid place-items-center rounded-lg text-[13px] md:text-[15px] font-semibold cursor-pointer transition-colors border",
                                        sel ? "bg-accent text-white border-accent" : col ? "text-white border-transparent" : "bg-surface border-line text-ink hover:bg-soft",
                                        hinted && !col && "ring-2 ring-gold animate-pulse")}
                                    style={col && !sel ? { background: col } : undefined}>
                                    {ch}
                                </div>
                            );
                        }))}
                    </div>
                </Card>

                <div className="flex flex-col gap-4">
                    <Card className="p-5">
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-[15px] font-semibold">Find {game.words.length} words</h2>
                            <Button kind="ghost" size="sm" onClick={hint} disabled={found.length === game.words.length}><FiZap className="text-gold" /> Hint</Button>
                        </div>
                        <ul className="flex flex-col">
                            {game.words.map((w, i) => {
                                const f = foundSet.has(w.word);
                                return (
                                    <li key={w.word} className="flex items-center gap-2.5 py-2 border-t border-line first:border-t-0">
                                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: f ? HUES[i % HUES.length] : "rgb(var(--line))" }} />
                                        <span className={cx("text-sm font-medium tracking-[0.04em]", f && "line-through text-muted")}>{w.word}</span>
                                        <span className="ml-auto text-xs text-muted tnum">{w.word.length}</span>
                                    </li>
                                );
                            })}
                        </ul>
                        <p className="text-xs text-muted mt-3">
                            Reward: {L.reward} credits, +1 if solved under 2 min{hints ? `, −${hints} for hints` : ". Each hint costs 1."}
                        </p>
                    </Card>
                    {lastFound && (
                        <Card key={lastFound.word} className="p-5 bg-soft border-accent/20 animate-fadeUp">
                            <div className="label text-accent">You found</div>
                            <div className="text-lg font-semibold tracking-[0.03em] mt-0.5">{lastFound.word}</div>
                            <p className="text-sm text-ink/80 mt-1 leading-relaxed">{lastFound.def.charAt(0).toUpperCase() + lastFound.def.slice(1)}</p>
                        </Card>
                    )}
                </div>
            </div>
        </GameShell>
    );
}
