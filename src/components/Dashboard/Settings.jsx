// Settings (ST1–ST6): Profile, Security, Preferences, Practice money; photo crop; reset; delete account.
import React, { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { FiUser, FiLock, FiSliders, FiRefreshCcw, FiCheck, FiUpload, FiSmile } from "react-icons/fi";
import AvatarPicker from "./AvatarPicker";
import { avatarStyleOf } from "../../utils/avatars";
import { updationEndpoints } from "../../api/api";
import { saveUser, setPhoto, removePhoto, resetPractice, deleteAccount } from "../../api/me";
import { setChargesOn } from "../../api/trade";
import { setToken } from "../slices/authSlice";
import { setUser } from "../slices/profileSlice";
import { getThemePref, setTheme } from "../../utils/theme";
import { setPref, usePrefs } from "../../utils/prefs";
import { inr } from "../../utils/format";
import { Page, PageHeader, Card, Button, Segmented, cx } from "../ui";
import { PasswordField, StrengthMeter } from "../authentication/AuthKit";
import usePortfolio from "./usePortfolio";

const SECTIONS = [
    { id: "profile", label: "Profile", icon: <FiUser /> },
    { id: "security", label: "Security", icon: <FiLock /> },
    { id: "preferences", label: "Preferences", icon: <FiSliders /> },
    { id: "practice", label: "Practice money", icon: <FiRefreshCcw /> },
];

const Input = React.forwardRef(function Input({ id, label, error, ...rest }, ref) {
    return (
        <div>
            <label htmlFor={id} className="block text-sm font-medium mb-1.5">{label}</label>
            <input id={id} ref={ref} {...rest} className={cx("h-11 w-full rounded-xl border bg-surface px-3.5 text-[15px] outline-none transition", error ? "border-down/60" : "border-line focus:border-accent/50 focus:ring-4 focus:ring-accent/10")} />
            {error && <p className="text-xs text-down mt-1.5">{error}</p>}
        </div>
    );
});

function SaveRow({ dirty, busy, saved, label = "Save changes" }) {
    return (
        <div className="flex items-center justify-end gap-3 pt-2">
            {saved && !dirty && <span className="text-sm text-up flex items-center gap-1.5 animate-fadeUp"><FiCheck /> Saved</span>}
            {dirty && <span className="text-sm text-muted">Unsaved changes</span>}
            <Button type="submit" disabled={!dirty || busy}>{busy ? "Saving…" : label}</Button>
        </div>
    );
}

/* ---------- ST2: photo with drag + zoom crop ---------- */
function PhotoCropper({ src, onCancel, onSave }) {
    const [zoom, setZoom] = useState(1.2);
    const [pos, setPos] = useState({ x: 0, y: 0 });
    const [img, setImg] = useState(null);
    const drag = useRef(null);
    const S = 240;
    useEffect(() => { const i = new Image(); i.onload = () => setImg(i); i.src = src; }, [src]);
    const base = img ? S / Math.min(img.width, img.height) : 1;
    const save = () => {
        const out = 256, c = document.createElement("canvas");
        c.width = out; c.height = out;
        const ctx = c.getContext("2d"), k = out / S, scale = base * zoom * k;
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, out, out);
        ctx.drawImage(img, out / 2 - (img.width * scale) / 2 + pos.x * k, out / 2 - (img.height * scale) / 2 + pos.y * k, img.width * scale, img.height * scale);
        onSave(c.toDataURL("image/jpeg", 0.86));
    };
    return (
        <div className="fixed inset-0 z-[1000] grid place-items-center bg-[#0a1628]/40 backdrop-blur-sm p-4">
            <div role="dialog" aria-modal="true" aria-label="Crop your photo" className="w-full max-w-[380px] rounded-2xl border border-line bg-surface shadow-pop p-6">
                <div className="font-semibold mb-1">Position your photo</div>
                <div className="text-sm text-muted mb-4">Drag to move, use the slider to zoom.</div>
                <div className="relative mx-auto rounded-full overflow-hidden bg-sunken cursor-grab active:cursor-grabbing touch-none" style={{ width: S, height: S }}
                    onPointerDown={(e) => { drag.current = { x: e.clientX - pos.x, y: e.clientY - pos.y }; e.currentTarget.setPointerCapture(e.pointerId); }}
                    onPointerMove={(e) => drag.current && setPos({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y })}
                    onPointerUp={() => { drag.current = null; }}>
                    {img && <img src={src} alt="" draggable={false} className="absolute max-w-none select-none pointer-events-none"
                        style={{ width: img.width * base * zoom, height: img.height * base * zoom, left: S / 2 - (img.width * base * zoom) / 2 + pos.x, top: S / 2 - (img.height * base * zoom) / 2 + pos.y }} />}
                </div>
                <label htmlFor="crop-zoom" className="sr-only">Zoom</label>
                <input id="crop-zoom" type="range" min="1" max="3" step="0.01" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full mt-5 accent-[#006BED]" />
                <div className="flex gap-2 mt-5">
                    <Button kind="ghost" className="flex-1" onClick={onCancel}>Cancel</Button>
                    <Button className="flex-1" onClick={save} disabled={!img}>Save photo</Button>
                </div>
            </div>
        </div>
    );
}

function ProfileSection({ user }) {
    const { token } = useSelector((s) => s.auth);
    const details = user.additionalDetails || {};
    const defaults = { firstName: user.firstName || "", lastName: user.lastName?.trim() || "", phoneNumber: details.phoneNumber ? String(details.phoneNumber) : "", gender: details.gender || "", about: details.about || "" };
    const { register, handleSubmit, reset, formState: { isDirty, isSubmitting, errors, isSubmitSuccessful } } = useForm({ defaultValues: defaults });
    const [crop, setCrop] = useState(null);
    const [picking, setPicking] = useState(false);
    const fileRef = useRef(null);
    const custom = String(user.image).startsWith("data:") || !!avatarStyleOf(user.image);

    const onSubmit = async (data) => {
        try {
            const fd = new FormData();
            Object.entries(data).forEach(([k, v]) => fd.append(k, v.trim ? v.trim() : v));
            fd.append("token", token);
            const res = await axios.post(updationEndpoints.UPDATE_DETAILS_API, fd);
            if (res.data.success) { saveUser(res.data.data); reset(data); }
        } catch (e) { toast.error(e?.response?.data?.toastMessage || "Couldn't save your profile"); throw e; }
    };
    const pick = (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        if (!/^image\//.test(f.type)) return toast.error("Choose an image file (JPG, PNG or WebP)");
        if (f.size > 8 * 1024 * 1024) return toast.error("That image is over 8 MB. Choose a smaller one.");
        const r = new FileReader(); r.onload = () => setCrop(r.result); r.readAsDataURL(f);
    };

    return (
        <Card className="p-6">
            <div className="flex flex-wrap items-center gap-4 pb-6 border-b border-line"
                onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick({ target: { files: e.dataTransfer.files, value: "" } }); }}>
                <img src={user.image} alt="" className="w-20 h-20 rounded-full object-cover ring-4 ring-soft" />
                <div className="min-w-0">
                    <div className="font-semibold text-lg">{user.firstName} {user.lastName}</div>
                    <div className="text-sm text-muted">{user.emailID} · member since {new Date(user.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</div>
                    <div className="text-xs text-muted mt-1">Pick a cartoon avatar, or drop a photo here.</div>
                </div>
                <div className="flex flex-wrap gap-2 ml-auto">
                    <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pick} id="photo-input" />
                    <Button kind="primary" onClick={() => setPicking(true)}><FiSmile /> Choose avatar</Button>
                    <Button kind="ghost" onClick={() => fileRef.current?.click()}><FiUpload /> Upload photo</Button>
                    {custom && <Button kind="quiet" onClick={() => removePhoto().catch(() => {})}>Use initials</Button>}
                </div>
            </div>
            <form onSubmit={handleSubmit(onSubmit)} className="grid sm:grid-cols-2 gap-4 pt-6" noValidate>
                <Input id="st-first" label="First name" error={errors.firstName?.message} {...register("firstName", { required: "First name can't be empty" })} />
                <Input id="st-last" label="Last name" {...register("lastName")} />
                <Input id="st-phone" label="Phone" type="tel" inputMode="numeric" placeholder="10-digit mobile number" error={errors.phoneNumber?.message}
                    {...register("phoneNumber", { validate: (v) => !v || /^\d{10}$/.test(v.replace(/\D/g, "")) || "Enter a 10-digit number" })} />
                <div>
                    <label htmlFor="st-gender" className="block text-sm font-medium mb-1.5">Gender</label>
                    <select id="st-gender" {...register("gender")} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-accent/50">
                        <option value="">Prefer not to say</option><option>Female</option><option>Male</option><option>Other</option>
                    </select>
                </div>
                <div className="sm:col-span-2">
                    <label htmlFor="st-about" className="block text-sm font-medium mb-1.5">About</label>
                    <textarea id="st-about" rows={3} maxLength={280} placeholder="A line about your investing goals" {...register("about")}
                        className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] outline-none focus:border-accent/50 focus:ring-4 focus:ring-accent/10" />
                </div>
                <div className="sm:col-span-2"><SaveRow dirty={isDirty} busy={isSubmitting} saved={isSubmitSuccessful} /></div>
            </form>
            {picking && <AvatarPicker current={user.image} onClose={() => setPicking(false)} />}
            {crop && <PhotoCropper src={crop} onCancel={() => setCrop(null)} onSave={async (url) => { setCrop(null); await setPhoto(url).catch(() => {}); }} />}
        </Card>
    );
}

function SecuritySection({ user }) {
    const { token } = useSelector((s) => s.auth);
    const { register, handleSubmit, watch, reset, formState: { errors, isSubmitting, isDirty, isSubmitSuccessful } } = useForm({ defaultValues: { currentPassword: "", newPassword: "", confirmNewPassword: "" } });
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const pw = watch("newPassword", "");
    const [confirmText, setConfirmText] = useState("");
    const [delPw, setDelPw] = useState("");
    const [deleting, setDeleting] = useState(false);
    const isDemo = /@demo\.stockvoyager\.local$/.test(user.emailID);

    const onSubmit = async (d) => {
        try {
            const fd = new FormData();
            fd.append("oldPassword", d.currentPassword);
            fd.append("newPassword", d.newPassword);
            fd.append("confirmNewPassword", d.confirmNewPassword);
            fd.append("token", token);
            const res = await axios.post(updationEndpoints.UPDATE_PASSWORD_API, fd);
            if (res.data.success) { toast.success("Password changed"); reset(); }
        } catch (e) { toast.error(e?.response?.data?.toastMessage || "Couldn't change the password"); throw e; }
    };
    const del = async () => {
        setDeleting(true);
        try {
            await deleteAccount(delPw);
            dispatch(setToken(null)); dispatch(setUser(null)); localStorage.clear();
            toast.success("Your account was deleted");
            navigate("/signup");
        } catch (e) { toast.error(e?.response?.data?.toastMessage || "Couldn't delete the account"); }
        setDeleting(false);
    };

    return (
        <div className="flex flex-col gap-4">
            <Card className="p-6">
                <h2 className="text-[15px] font-semibold mb-4">Change password</h2>
                <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 max-w-[420px]" noValidate>
                    <PasswordField id="sec-current" label="Current password" autoComplete="current-password" error={errors.currentPassword?.message}
                        {...register("currentPassword", { required: "Enter your current password" })} />
                    <div>
                        <PasswordField id="sec-new" label="New password" autoComplete="new-password" error={errors.newPassword?.message}
                            {...register("newPassword", { required: "Choose a new password", minLength: { value: 8, message: "Use at least 8 characters" } })} />
                        <StrengthMeter password={pw} />
                    </div>
                    <PasswordField id="sec-confirm" label="Confirm new password" autoComplete="new-password" error={errors.confirmNewPassword?.message}
                        {...register("confirmNewPassword", { required: "Confirm the new password", validate: (v) => v === pw || "Passwords don't match" })} />
                    <SaveRow dirty={isDirty} busy={isSubmitting} saved={isSubmitSuccessful} label="Update password" />
                </form>
            </Card>
            <Card className="p-6 border-down/30">
                <h2 className="text-[15px] font-semibold text-down">Delete account</h2>
                <p className="text-sm text-muted mt-1 max-w-[60ch]">This permanently removes your account, portfolio, transactions, watchlists and credits. It can't be undone.</p>
                <div className="grid sm:grid-cols-2 gap-3 mt-4 max-w-[560px]">
                    <div>
                        <label htmlFor="del-confirm" className="block text-sm font-medium mb-1.5">Type DELETE to confirm</label>
                        <input id="del-confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off"
                            className="h-11 w-full rounded-xl border border-line bg-surface px-3.5 outline-none focus:border-down/50" />
                    </div>
                    {!isDemo && (
                        <div>
                            <label htmlFor="del-pw" className="block text-sm font-medium mb-1.5">Your password</label>
                            <input id="del-pw" type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} autoComplete="current-password"
                                className="h-11 w-full rounded-xl border border-line bg-surface px-3.5 outline-none focus:border-down/50" />
                        </div>
                    )}
                </div>
                <Button kind="sell" className="mt-4" disabled={confirmText !== "DELETE" || (!isDemo && !delPw) || deleting} onClick={del}>
                    {deleting ? "Deleting…" : "Delete my account"}
                </Button>
            </Card>
        </div>
    );
}

function PrefRow({ title, hint, children }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 py-4 border-t border-line first:border-t-0">
            <div><div className="font-medium text-sm">{title}</div><div className="text-xs text-muted mt-0.5">{hint}</div></div>
            {children}
        </div>
    );
}

function Switch({ on, label, onClick, disabled }) {
    return (
        <button type="button" role="switch" aria-label={label} aria-checked={on} onClick={onClick} disabled={disabled}
            className={cx("relative w-11 h-6 rounded-full transition-colors disabled:opacity-60", on ? "bg-accent" : "bg-sunken border border-line")}>
            <span className={cx("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-[left]", on ? "left-[22px]" : "left-0.5")} />
        </button>
    );
}

function PreferencesSection() {
    const prefs = usePrefs();
    const [theme, setT] = useState(getThemePref);
    const chargesOn = useSelector((s) => s.profile.user?.chargesOn !== false);
    const [savingCharges, setSavingCharges] = useState(false);
    const toggleBeginner = async () => {
        setSavingCharges(true);
        try {
            await setChargesOn(!chargesOn);
            toast.success(chargesOn ? "Beginner mode on: trades have no charges" : "Real-world charges are on");
        } catch (e) {
            toast.error("Couldn't change this. Try again.");
        }
        setSavingCharges(false);
    };
    return (
        <Card className="p-6">
            <PrefRow title="Beginner mode" hint="Trade without brokerage, STT and other charges. Turn it off to see what trades cost in real life.">
                <Switch on={!chargesOn} label="Beginner mode: no trading charges" onClick={toggleBeginner} disabled={savingCharges} />
            </PrefRow>
            <PrefRow title="Theme" hint="Auto follows your device's light or dark setting.">
                <Segmented size="sm" options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "auto", label: "Auto" }]} value={theme}
                    onChange={(t) => { setT(t); setTheme(t); }} />
            </PrefRow>
            <PrefRow title="Default chart period" hint="Used by charts like Portfolio vs NIFTY 50.">
                <Segmented size="sm" options={["1M", "3M", "1Y"]} value={prefs.chartPeriod} onChange={(v) => setPref("chartPeriod", v)} />
            </PrefRow>
            <PrefRow title="Market status in the top bar" hint="Shows whether NSE is open and when it opens next.">
                <button type="button" role="switch" aria-label="Show market status in the top bar" aria-checked={prefs.showMarketChip} onClick={() => setPref("showMarketChip", !prefs.showMarketChip)}
                    className={cx("relative w-11 h-6 rounded-full transition-colors", prefs.showMarketChip ? "bg-accent" : "bg-sunken border border-line")}>
                    <span className={cx("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-[left]", prefs.showMarketChip ? "left-[22px]" : "left-0.5")} />
                </button>
            </PrefRow>
            <p className="text-xs text-muted pt-3">Beginner mode is saved to your account. The other preferences are saved on this device.</p>
        </Card>
    );
}

function PracticeSection() {
    const { totals, holdings } = usePortfolio();
    const trades = useSelector((s) => s.profile.user?.transactions?.length ?? 0);
    const [text, setText] = useState("");
    const [busy, setBusy] = useState(false);
    const go = async () => { setBusy(true); await resetPractice().catch(() => {}); setBusy(false); setText(""); };
    return (
        <Card className="p-6">
            <h2 className="text-[15px] font-semibold">Start over</h2>
            <p className="text-sm text-muted mt-1 max-w-[60ch]">Clears your holdings and trade history and puts your virtual wallet back to ₹10,00,000. Credits, watchlists and quiz progress stay.</p>
            <div className="grid grid-cols-3 gap-4 my-5 max-w-[520px]">
                <div><div className="label">Cash</div><div className="tnum font-medium mt-1">{inr(totals.cash, { decimals: 0 })}</div></div>
                <div><div className="label">Holdings</div><div className="tnum font-medium mt-1">{holdings.length}</div></div>
                <div><div className="label">Trades</div><div className="tnum font-medium mt-1">{trades}</div></div>
            </div>
            <label htmlFor="reset-confirm" className="block text-sm font-medium mb-1.5">Type RESET to confirm</label>
            <div className="flex flex-wrap gap-2">
                <input id="reset-confirm" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" className="h-10 w-48 rounded-xl border border-line bg-surface px-3.5 outline-none focus:border-accent/50" />
                <Button kind="sell" disabled={text !== "RESET" || busy} onClick={go}>{busy ? "Resetting…" : "Reset practice money"}</Button>
            </div>
        </Card>
    );
}

export default function Settings() {
    const { user } = useSelector((s) => s.profile);
    const [tab, setTab] = useState("profile");
    if (!user) return null;
    return (
        <Page>
            <PageHeader title="Settings" />
            <div className="grid grid-cols-1 gap-5 md:grid-cols-[220px_minmax(0,1fr)] items-start">
                <nav aria-label="Settings sections" className="md:sticky md:top-24 flex md:flex-col gap-1 overflow-x-auto">
                    {SECTIONS.map((s) => (
                        <button key={s.id} type="button" onClick={() => setTab(s.id)} aria-current={tab === s.id ? "page" : undefined}
                            className={cx("flex items-center gap-2.5 h-10 px-3 rounded-xl text-sm font-medium whitespace-nowrap transition", tab === s.id ? "bg-soft text-accent" : "text-muted hover:text-ink hover:bg-sunken")}>
                            {s.icon}{s.label}
                        </button>
                    ))}
                </nav>
                <div className="min-w-0">
                    {tab === "profile" && <ProfileSection user={user} key={user._id} />}
                    {tab === "security" && <SecuritySection user={user} />}
                    {tab === "preferences" && <PreferencesSection />}
                    {tab === "practice" && <PracticeSection />}
                </div>
            </div>
        </Page>
    );
}
