"use client";

import { motion } from "framer-motion";
import { User, CheckCircle, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { apiFetch, getAuthToken } from "@/lib/api";

export default function ProfilePage() {
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("Counsel");
  const [barNumber, setBarNumber] = useState("IN-2026-DEL");
  const [jurisdiction, setJurisdiction] = useState("Supreme Court of India & High Courts");
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    let ignore = false;

    const loadProfile = async () => {
      await Promise.resolve();
      const token = getAuthToken();
      if (!token) {
        if (!ignore) setLoading(false);
        return;
      }

      try {
        const res = await apiFetch("/api/v1/auth/me");
        if (res.ok) {
          const data = await res.json();
          if (!ignore && data && data.email) {
            setEmail(data.email);
            const namePart = data.email.split("@")[0];
            setName(namePart.charAt(0).toUpperCase() + namePart.slice(1));
          }
        }
      } catch (err) {
        console.error("Profile load error:", err);
      } finally {
        if (!ignore) setLoading(false);
      }
    };

    void loadProfile();
    return () => {
      ignore = true;
    };
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 3000);
  };

  return (
    <div className="space-y-6 pb-10 max-w-3xl mx-auto">
      <div>
        <h1 className="text-3xl font-serif font-semibold text-ivory mb-2">Profile</h1>
        <p className="text-white/50">Manage your verified legal credentials, authentication, and practice details.</p>
      </div>

      {savedFeedback && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-xs flex items-center gap-2"
        >
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>Profile preferences saved successfully.</span>
        </motion.div>
      )}

      <div className="glass rounded-2xl border border-white/5 bg-white/5 overflow-hidden">
        <div className="p-6 sm:p-8 flex items-start gap-6 border-b border-white/5">
          <div className="w-20 h-20 rounded-full bg-navy border border-gold/30 flex items-center justify-center shrink-0 shadow-xl">
            <User className="w-9 h-9 text-gold" />
          </div>
          <div>
            <h2 className="text-2xl font-serif font-medium text-ivory">
              {loading ? <Loader2 className="w-5 h-5 animate-spin text-gold" /> : name}
            </h2>
            <p className="text-gold/80 mb-2 text-sm font-medium">
              Legal Practitioner &bull; {jurisdiction}
            </p>
            <p className="text-xs text-white/40 font-mono">
              Account ID: {email ? email : "Authorized Legal User"}
            </p>
          </div>
        </div>
        
        <form onSubmit={handleSave} className="p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-medium text-white/50 uppercase tracking-wider">Practitioner Name</label>
              <input 
                type="text" 
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-charcoal/50 border border-white/10 rounded-lg py-2.5 px-4 text-sm text-ivory focus:outline-none focus:ring-1 focus:ring-gold" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-white/50 uppercase tracking-wider">Registered Email</label>
              <input 
                type="email" 
                value={email}
                readOnly
                className="w-full bg-charcoal/30 border border-white/5 rounded-lg py-2.5 px-4 text-sm text-white/60 cursor-not-allowed focus:outline-none" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-white/50 uppercase tracking-wider">Bar / Enrollment Number</label>
              <input 
                type="text" 
                value={barNumber}
                onChange={(e) => setBarNumber(e.target.value)}
                className="w-full bg-charcoal/50 border border-white/10 rounded-lg py-2.5 px-4 text-sm text-ivory focus:outline-none focus:ring-1 focus:ring-gold" 
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-white/50 uppercase tracking-wider">Primary Jurisdiction</label>
              <input 
                type="text" 
                value={jurisdiction}
                onChange={(e) => setJurisdiction(e.target.value)}
                className="w-full bg-charcoal/50 border border-white/10 rounded-lg py-2.5 px-4 text-sm text-ivory focus:outline-none focus:ring-1 focus:ring-gold" 
              />
            </div>
          </div>
          
          <div className="pt-4 border-t border-white/5 flex justify-end">
            <button 
              type="submit"
              className="px-6 py-2.5 rounded-lg bg-gold text-charcoal hover:bg-gold/90 transition-all text-sm font-semibold shadow-[0_0_15px_rgba(212,175,55,0.2)]"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

