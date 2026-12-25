"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { apiFetch, clearAuthToken, formatApiError, getAuthToken } from "@/lib/api";
import { useAppearance } from "./Appearance";

const primary = "rounded-lg bg-gold px-4 py-2 font-semibold text-charcoal disabled:opacity-50";
const descriptions: Record<string, string> = {
  Notifications: "Choose which recent uploads appear under the bell in this browser.",
  "Privacy & Data": "Control notification previews and download your account information.",
  Security: "Change your password or sign out of this browser.",
};

export default function AccountPanel({ section }: { section: string }) {
  const { preferences, update } = useAppearance();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  function toggle(name: "completed" | "failed" | "hideNames", label: string) {
    return (
      <button type="button" role="switch" aria-checked={preferences[name]}
        className="flex w-full items-center justify-between gap-4 text-left"
        onClick={() => update({ [name]: !preferences[name] })}>
        {label}
        <span className={`relative h-6 w-12 shrink-0 rounded-full ${preferences[name] ? "bg-gold" : "bg-white/20"}`}>
          <span className={`absolute top-1 left-1 size-4 rounded-full transition-transform ${preferences[name] ? "translate-x-6 bg-charcoal" : "bg-ivory"}`} />
        </span>
      </button>
    );
  }

  async function download() {
    setBusy(true);
    setMessage("");
    try {
      const token = getAuthToken();
      if (!token) throw new Error();
      const [profile, documents] = await Promise.all(["auth/me", "documents"].map(async path => {
        const response = await apiFetch("/api/v1/" + path);
        if (!response.ok) throw new Error();
        return response.json();
      }));
      if (token !== getAuthToken()) throw new Error();
      const blob = new Blob([JSON.stringify({ profile, documents }, null, 2)], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "lexiai-account.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      setMessage("Download started. Keep the file private.");
    } catch {
      setMessage("Could not export data. Check your sign-in and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const current = fields.get("current");
    const next = String(fields.get("new"));
    if (next !== fields.get("confirm")) return setMessage("New passwords do not match.");
    if (next === current) return setMessage("Choose a different password.");
    if (new TextEncoder().encode(next).length > 72) return setMessage("Use at most 72 bytes.");
    setMessage("");
    setBusy(true);
    try {
      const response = await apiFetch("/api/v1/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ current_password: current, new_password: next }),
      });
      if (!response.ok) return setMessage(formatApiError(await response.json(), "Password change failed."));
      form.reset();
      setMessage("Password updated. Existing sessions remain signed in.");
    } catch {
      setMessage("Could not confirm the change. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="text-sm text-ivory">
      <div className="border-b border-white/10 p-6">
        <h2 className="text-xl font-medium">{section}</h2>
        <p className="mt-1 text-white/60">{descriptions[section]}</p>
      </div>
      <div className="p-6 space-y-6">
        {section === "Notifications" && <>
          {toggle("completed", "Completed uploads")}
          {toggle("failed", "Failed uploads")}
          <p className="text-white/60">The bell shows up to five matching uploads. Open it to refresh.</p>
        </>}
        {section === "Privacy & Data" && <>
          {toggle("hideNames", "Hide filenames in notifications")}
          <div className="space-y-3 border-t border-white/10 pt-5">
            <h3 className="font-semibold">Your data</h3>
            <p className="text-white/60">Export your profile and document list as JSON. This includes filenames and excludes document contents and chats.</p>
            <button className={primary} disabled={busy} onClick={download}>{busy ? "Preparing…" : "Download account data"}</button>
            <Link className="block text-gold underline" href="/documents">Manage documents</Link>
          </div>
        </>}
        {section === "Security" && <>
          <form className="space-y-4" onSubmit={changePassword}>
            {([["current", "Current password"], ["new", "New password"], ["confirm", "Confirm new password"]] as const).map(([name, label]) => (
              <label key={name} className="block">{label}
                <input required disabled={busy} name={name} type="password" maxLength={72}
                  minLength={name === "current" ? 1 : 8}
                  autoComplete={name === "current" ? "current-password" : "new-password"}
                  className="block mt-2 rounded-lg border border-white/20 bg-charcoal w-full p-3 focus:outline-gold" />
              </label>
            ))}
            <p className="text-xs text-white/60">Use at least 8 characters and no more than 72 bytes.</p>
            <button className={primary} disabled={busy}>{busy ? "Updating…" : "Change password"}</button>
          </form>
          <button className="text-gold underline" disabled={busy} onClick={() => {
            clearAuthToken();
            window.location.replace("/login");
          }}>Sign out of this browser</button>
        </>}
        <p role="status">{message}</p>
      </div>
    </section>
  );
}
