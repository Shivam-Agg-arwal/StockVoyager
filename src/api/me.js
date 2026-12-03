// Account actions for the new features (credits, watchlists, alerts, saved questions).
// Every call returns the fresh user and syncs it into Redux + localStorage.
import axios from "axios";
import toast from "react-hot-toast";
import store from "../components/store/store";
import { setUser } from "../components/slices/profileSlice";

const API = (import.meta.env.VITE_API_URL || "http://localhost:4000") + "/api/v1/me";

export function saveUser(user) {
    if (!user) return;
    store.dispatch(setUser(user));
    try { localStorage.setItem("StockVoyager_user", JSON.stringify(user)); } catch (e) { /* storage full or blocked */ }
}

async function call(path, body, { quiet = false } = {}) {
    const token = store.getState().auth.token;
    try {
        const res = body === undefined
            ? await axios.get(API + path, { headers: { Authorization: `Bearer ${token}` } })
            : await axios.post(API + path, body, { headers: { Authorization: `Bearer ${token}` } });
        saveUser(res.data.data);
        if (!quiet && res.data.toastMessage) toast.success(res.data.toastMessage);
        return res.data.data;
    } catch (err) {
        const msg = err?.response?.data?.toastMessage || "Something went wrong. Check your connection and try again.";
        if (!quiet) toast.error(msg);
        throw err;
    }
}

export const refreshUser = () => call("", undefined, { quiet: true });
export const addCredits = (amount, reason) => call("/credits", { amount, reason });

export const createList = (name) => call("/watchlists/create", { name });
export const renameList = (listId, name) => call("/watchlists/rename", { listId, name });
export const deleteList = (listId) => call("/watchlists/delete", { listId });
export const addToList = (listId, symbol) => call("/watchlists/add", { listId, symbol });
export const removeFromList = (listId, symbol) => call("/watchlists/remove", { listId, symbol });

export const addAlert = (symbol, target, direction) => call("/alerts/add", { symbol, target, direction });
export const removeAlert = (alertId) => call("/alerts/remove", { alertId });
export const markAlertTriggered = (alertId) => call("/alerts/triggered", { alertId }, { quiet: true });

export const toggleSavedQuestion = (questionId) => call("/savedQuestions/toggle", { questionId });

export async function recordSnapshot(curr_value, buy_value) {
    const token = store.getState().auth.token;
    try {
        const res = await axios.post(API + "/snapshot", { curr_value, buy_value }, { headers: { Authorization: `Bearer ${token}` } });
        if (res.data.data) saveUser(res.data.data);
    } catch (e) { /* history is best-effort */ }
}

export const setPhoto = (image) => call("/photo", { image });
export const removePhoto = () => call("/photo/remove", {});
export const setAvatar = (style, seed) => call("/avatar", { style, seed });
export const resetPractice = () => call("/reset", {});

export async function deleteAccount(password) {
    const token = store.getState().auth.token;
    const res = await axios.post(API + "/delete", { confirm: "DELETE", password }, { headers: { Authorization: `Bearer ${token}` } });
    return res.data;
}

export async function getHub() {
    const token = store.getState().auth.token;
    const res = await axios.get(API + "/hub", { headers: { Authorization: `Bearer ${token}` } });
    return res.data.data;
}
export const claimChallenge = () => call("/challenge/claim", {});

export const addGoal = (name, target, by) => call("/goals/add", { name, target, by });
export const removeGoal = (id) => call("/goals/remove", { id });
export const finishOnboarding = () => call("/onboarding/done", {}, { quiet: true });
export const claimMission = (id) => call("/missions/claim", { id });
