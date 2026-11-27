"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/arc/button/button";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import {
  applyTheme,
  readPreference,
  savePreference,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/theme";

const CHANGE_EVENT = "kharcha-theme-change";

function subscribe(onChange: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => {
    if (readPreference() === "system") applyTheme("system");
    onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  media.addEventListener("change", onSystem);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
    media.removeEventListener("change", onSystem);
  };
}

function choose(next: ThemePreference) {
  savePreference(next);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** The saved preference (server render assumes "system"). */
function usePreference() {
  return useSyncExternalStore(subscribe, readPreference, () => "system" as const);
}

/** The theme actually on screen, read from <html data-theme>, which the head script set before paint. */
function useResolvedTheme(): ResolvedTheme | null {
  return useSyncExternalStore(
    subscribe,
    () => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light"),
    () => null,
  );
}

/** Keeps data-theme following the phone while the preference is "system". Mount once. */
export function ThemeSync() {
  const pref = usePreference();
  useEffect(() => applyTheme(pref), [pref]);
  return null;
}

/** Header icon button: flips between light and dark (an explicit choice that overrides the system). */
export function ThemeToggle() {
  const isDark = useResolvedTheme() === "dark";
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      data-testid="theme-toggle"
      onClick={() => choose(isDark ? "light" : "dark")}
    >
      {isDark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
    </Button>
  );
}

const options = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

/** Settings control: light, dark, or follow the phone. */
export function ThemeSelector() {
  const pref = usePreference();
  return (
    <SegmentedControl
      label="Theme"
      options={options}
      value={pref}
      onValueChange={(v) => choose(v as ThemePreference)}
      fullWidth
    />
  );
}
