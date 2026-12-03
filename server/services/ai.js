// Free-tier AI through Groq (OpenAI-compatible chat API). Every failure becomes a clear, user-facing message.
const API = process.env.GROQ_API_URL || "https://api.groq.com/openai/v1/chat/completions"; // URL override is for tests
const model = () => process.env.GROQ_MODEL || "openai/gpt-oss-120b";

class AiError extends Error {
    constructor(code, message, status = 503, retryAfter) { super(message); this.code = code; this.status = status; this.retryAfter = retryAfter; }
}

function waitText(sec) {
    if (!sec || sec < 60) return "a minute";
    if (sec < 3600) return `${Math.ceil(sec / 60)} minutes`;
    return `${Math.ceil(sec / 3600)} hours`;
}

async function chat(messages, { maxTokens = 700, json = false, temperature = 0.4 } = {}) {
    const key = process.env.GROQ_API_KEY;
    if (!key) throw new AiError("not_configured", "AI isn't set up on this server yet.", 503);
    let r;
    try {
        r = await fetch(API, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
            body: JSON.stringify({ model: model(), messages, max_tokens: maxTokens + 600, temperature, ...(/gpt-oss|qwen/.test(model()) ? { reasoning_effort: "low" } : {}), ...(json ? { response_format: { type: "json_object" } } : {}) }),
            signal: AbortSignal.timeout(30000),
        });
    } catch (e) {
        throw new AiError("unreachable", "The AI service didn't answer. Try again in a moment.", 503);
    }
    if (r.status === 429) {
        const body = await r.text().catch(() => "");
        const sec = Number(r.headers.get("retry-after")) || null;
        const daily = /per day|TPD|RPD/i.test(body);
        throw new AiError("quota", daily
            ? "StockVoyager's free AI limit for today is used up. It resets tomorrow, so try again then."
            : `The free AI limit is busy right now. Try again in ${waitText(sec)}.`, 429, sec);
    }
    if (r.status === 401 || r.status === 403) throw new AiError("key", "The AI key has expired or is invalid. The app owner needs to update it.", 503);
    if (!r.ok) throw new AiError("failed", "The AI couldn't answer this time. Try again in a moment.", 503);
    const d = await r.json();
    const text = d.choices?.[0]?.message?.content || "";
    if (!json) return text.trim();
    try { return JSON.parse(text); } catch (e) { throw new AiError("failed", "The AI gave an unreadable answer. Try again.", 503); }
}

module.exports = { chat, AiError };
