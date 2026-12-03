// AI calls. Errors come back as { error: "friendly message", code } instead of throwing, so the UI can show them inline.
import axios from "axios";
import store from "../components/store/store";

const BASE = (import.meta.env.VITE_API_URL || "http://localhost:4000") + "/api/v1/ai";
const auth = () => ({ headers: { Authorization: `Bearer ${store.getState().auth.token}` } });
const asError = (err) => ({
    error: err?.response?.data?.message || "Couldn't reach the AI. Check your connection and try again.",
    code: err?.response?.data?.code || "network",
});

export const aiStatus = () => axios.get(`${BASE}/status`, auth()).then((r) => r.data).catch(() => null);
export const explainStock = (symbol) => axios.get(`${BASE}/explain/${encodeURIComponent(symbol)}`, auth()).then((r) => r.data).catch(asError);
export const askVee = (messages) => axios.post(`${BASE}/chat`, { messages }, auth()).then((r) => r.data).catch(asError);
