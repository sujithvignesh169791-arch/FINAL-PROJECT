"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";

export type Theme = "dark" | "light" | "system";
type Preferences = { theme: Theme; compact: boolean; contrast: boolean; completed: boolean; failed: boolean; hideNames: boolean };
const defaults: Preferences = { theme: "dark", compact: false, contrast: true, completed: true, failed: true, hideNames: true };
const key = "lexiai.appearance";
const Appearance = createContext<{
  preferences: Preferences;
  update: (patch: Partial<Preferences>) => void;
} | null>(null);

function readPreferences(): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "{}");
    return {
      theme: value.theme === "light" || value.theme === "system" ? value.theme : "dark",
      compact: value.compact === true,
      contrast: value.contrast !== false,
      completed: value.completed !== false,
      failed: value.failed !== false,
      hideNames: value.hideNames !== false,
    };
  } catch {
    return defaults;
  }
}

const systemLight = () => window.matchMedia("(prefers-color-scheme: light)");
function subscribe(onChange: () => void) {
  const media = systemLight();
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function useAppearance() {
  const context = useContext(Appearance);
  if (!context) throw new Error("Missing AppearanceProvider");
  return context;
}

export default function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const [preferences, setPreferences] = useState(defaults);
  const light = useSyncExternalStore(subscribe, () => systemLight().matches, () => false);
  useEffect(() => {
    const refresh = () => setPreferences(readPreferences());
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);

  function update(patch: Partial<Preferences>) {
    const next = { ...preferences, ...patch };
    setPreferences(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Keep the current session usable when browser storage is disabled.
    }
  }

  const theme = preferences.theme === "system" ? (light ? "light" : "dark") : preferences.theme;
  return (
    <Appearance.Provider value={{ preferences, update }}>
      <div className="workspace" data-theme={theme} data-compact={preferences.compact}
        data-contrast={preferences.contrast}>
        {children}
      </div>
    </Appearance.Provider>
  );
}
