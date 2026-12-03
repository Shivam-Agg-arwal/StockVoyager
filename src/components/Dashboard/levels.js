// Credits → levels (shared by Wallet, Games and results screens).
export const LEVELS = [
    { min: 0, name: "Rookie" },
    { min: 25, name: "Learner" },
    { min: 60, name: "Trader" },
    { min: 120, name: "Investor" },
    { min: 200, name: "Voyager" },
];

export function levelOf(credits = 0) {
    let i = 0;
    while (i + 1 < LEVELS.length && credits >= LEVELS[i + 1].min) i++;
    const cur = LEVELS[i], next = LEVELS[i + 1];
    return {
        level: i + 1,
        name: cur.name,
        next,
        toNext: next ? next.min - credits : 0,
        progress: next ? ((credits - cur.min) / (next.min - cur.min)) * 100 : 100,
    };
}
