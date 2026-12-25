"use client";

import { useAppearance } from "@/components/app/Appearance";
import { useState } from "react";
import AccountPanel from "@/components/app/AccountPanel";
import { Bell, Lock, Monitor, Shield } from "lucide-react";

export default function SettingsPage() {
  const [section, setSection] = useState("Appearance");
  const { preferences, update } = useAppearance();
  return (
    <div className="space-y-6 pb-10 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-serif font-semibold text-ivory mb-2">Settings</h1>
        <p className="text-white/50">Manage workspace preferences, security, and notifications.</p>
      </div>

      <div className="flex flex-col md:flex-row gap-8">
        {/* Settings Navigation */}
        <div className="w-full md:w-64 shrink-0 space-y-1">
          {[
            { icon: Monitor, label: "Appearance" },
            { icon: Bell, label: "Notifications" },
            { icon: Shield, label: "Privacy & Data" },
            { icon: Lock, label: "Security" },
          ].map((item, i) => (
            <button 
              key={i}
              aria-pressed={section === item.label}
              onClick={() => setSection(item.label)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition-colors ${
                section === item.label
                  ? 'bg-gold/10 text-gold font-medium border border-gold/20' 
                  : 'text-white/60 hover:bg-white/5 hover:text-ivory border border-transparent'
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </div>

        {/* Settings Content */}
        <div className="flex-1 glass rounded-2xl border border-white/5 bg-white/5 overflow-hidden">
          {section !== "Appearance" ? <AccountPanel key={section} section={section} /> : <>
          <div className="p-6 border-b border-white/5">
            <h2 className="text-xl font-medium text-ivory">Appearance</h2>
            <p className="text-sm text-white/50 mt-1">Customize how LEXIAI looks on your device.</p>
          </div>
          
          <div className="p-6 space-y-8">
            <div className="space-y-4">
              <h3 className="text-sm font-medium text-white/70 uppercase tracking-wider">Theme</h3>
              <div className="grid grid-cols-3 gap-2 sm:gap-4" role="group" aria-label="Theme">
                {(["dark", "light", "system"] as const).map(theme => (
                  <button key={theme} type="button" aria-pressed={preferences.theme === theme}
                    onClick={() => update({ theme })}
                    className="rounded-xl border-2 border-white/10 p-2 sm:p-4 hover:border-gold/60 aria-pressed:border-gold aria-pressed:bg-gold/10 focus-visible:outline-2 focus-visible:outline-gold">
                    <span className="block h-20 rounded border border-white/20 mb-2"
                      style={{ background: theme === "system"
                        ? "linear-gradient(115deg, #171717 50%, #fdfbf7 50%)"
                        : theme === "light" ? "#fdfbf7" : "#171717" }} />
                    <span className="text-xs text-ivory font-medium">
                      {{ dark: "Dark (Default)", light: "Light", system: "System" }[theme]}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 pt-6 border-t border-white/5">
              {([
                ["compact", "Compact Mode", "Reduce spacing in tables and lists to fit more content."],
                ["contrast", "High Contrast Text", "Increase contrast for better readability."],
              ] as const).map(([name, label, description]) => (
                <div key={name} className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-medium text-ivory">{label}</h3>
                    <p className="text-xs text-white/50 mt-1">{description}</p>
                  </div>
                  <button type="button" role="switch" aria-label={label} aria-checked={preferences[name]}
                    onClick={() => update({ [name]: !preferences[name] })}
                    className="w-12 h-6 shrink-0 bg-white/20 aria-checked:bg-gold rounded-full relative focus-visible:outline-2 focus-visible:outline-gold">
                    <span className={`absolute left-1 top-1 size-4 rounded-full transition-transform ${preferences[name] ? "translate-x-6 bg-charcoal" : "bg-ivory"}`} />
                  </button>
                </div>
              ))}
            </div>
          </div>
          </>}
        </div>
      </div>
    </div>
  );
}
