// Ready-made cartoon avatars (DiceBear). The server only accepts these styles; keep in sync with server/controllers/Me.js.
export const AVATAR_STYLES = [
    { id: "notionists", label: "Sketch" },
    { id: "adventurer", label: "Adventurer" },
    { id: "lorelei", label: "Lorelei" },
    { id: "micah", label: "Micah" },
    { id: "avataaars", label: "Classic" },
    { id: "personas", label: "Personas" },
    { id: "big-smile", label: "Smiley" },
    { id: "fun-emoji", label: "Emoji" },
];
// soft backgrounds in the app's blue family (plus two warm ones)
const BG = "dbe8ff,c7dbff,e3f0ff,d9f2ea,fdecd2,f3e4ff";
export const avatarUrl = (style, seed) => `https://api.dicebear.com/9.x/${style}/svg?seed=${encodeURIComponent(seed)}&radius=50&backgroundColor=${BG}`;

const WORDS = ["Nifty", "Sensex", "Bull", "Bear", "Ruby", "Mango", "Kite", "Comet", "Pixel", "Maple", "Tiger", "Lotus", "Orbit", "Chai", "Rocket", "Coral", "Neem", "Zara", "Indus", "Monsoon", "Saffron", "Peacock", "Ganga", "Banyan"];
export function randomSeeds(n = 12) {
    return Array.from({ length: n }, () => `${WORDS[Math.floor(Math.random() * WORDS.length)]}${Math.floor(Math.random() * 900 + 100)}`);
}
// "notionists" from a stored avatar URL, or null for photos / initials
export function avatarStyleOf(image) {
    const m = /api\.dicebear\.com\/\d+\.x\/([a-z-]+)\//.exec(String(image || ""));
    return m && m[1] !== "initials" ? m[1] : null;
}
