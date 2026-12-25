"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch, getAuthToken } from "@/lib/api";
import { useAppearance } from "./Appearance";

type Upload = { id: string; filename: string; upload_status: string; created_at: string };

export default function Notifications() {
  const { preferences } = useAppearance();
  const [open, setOpen] = useState(false);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [status, setStatus] = useState("");
  const enabled = preferences.completed || preferences.failed;

  useEffect(() => {
    if (!open || !enabled) return;
    let cancelled = false;
    async function refresh() {
      try {
        if (!getAuthToken()) throw new Error();
        const response = await apiFetch("/api/v1/documents");
        if (!response.ok) throw new Error();
        const items: Upload[] = await response.json();
        if (!cancelled) {
          setUploads(items.sort((a, b) => b.created_at.localeCompare(a.created_at)));
          setStatus("");
        }
      } catch {
        if (!cancelled) setStatus("Could not load uploads. Close and reopen to retry.");
      }
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [open, enabled]);

  const items = uploads.filter(({ upload_status: state }) =>
    (state === "completed" && preferences.completed) || (state === "failed" && preferences.failed)
  ).slice(0, 5);

  return (
    <div className="relative" onKeyDown={e => { if (e.key === "Escape") setOpen(false); }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button aria-label="View notifications" aria-expanded={open}
        className="p-2 text-ivory hover:bg-white/5 rounded-full"
        onClick={() => { setStatus("Loading uploads…"); setUploads([]); setOpen(!open); }}>
        <Bell className="size-5" />
      </button>
      {open && <section aria-label="Recent uploads" className="absolute right-[-6rem] sm:right-0 top-12 w-72 max-w-[90vw] rounded-xl bg-charcoal border border-white/20 shadow-xl p-4 text-sm text-ivory space-y-3">
        <h2 className="font-semibold">Recent uploads</h2>
        {!enabled ? <p>Upload notifications are off.</p> : status ? <p>{status}</p> :
          items.length === 0 ? <p>No matching uploads yet.</p> : items.map(item => (
            <Link href="/documents" key={item.id} onClick={() => setOpen(false)} className="block border-t border-white/10 pt-2">
              <span className="block truncate">{preferences.hideNames ? "Upload" : item.filename} · {item.upload_status}</span>
              <span className="text-xs text-white/60">{new Date(item.created_at).toLocaleString()}</span>
            </Link>
          ))}
      </section>}
    </div>
  );
}
