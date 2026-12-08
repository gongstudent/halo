import { useCallback, useEffect, useMemo, useState } from "react";
import type { ThemeMode } from "../types/garden";

const THEME_KEY = "dg:theme";
const THEME_MODES: readonly ThemeMode[] = ["light", "dark", "system"];

function readTheme(defaultMode: ThemeMode): ThemeMode {
  if (typeof window === "undefined") {
    return defaultMode;
  }
  const stored = window.localStorage.getItem(THEME_KEY);
  return stored === "light" || stored === "dark" || stored === "system"
    ? stored
    : defaultMode;
}

function systemPrefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

export function useTheme(
  defaultMode: ThemeMode = "system",
): {
  mode: ThemeMode;
  resolvedDark: boolean;
  cycleTheme: () => void;
  setTheme: (m: ThemeMode) => void;
} {
  const [mode, setMode] = useState<ThemeMode>(() => readTheme(defaultMode));
  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  const resolvedDark = mode === "dark" || (mode === "system" && systemDark);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => setSystemDark(media.matches);
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", resolvedDark);
    root.style.colorScheme = resolvedDark ? "dark" : "light";
  }, [resolvedDark]);

  const setTheme = useCallback((nextMode: ThemeMode) => {
    setMode(nextMode);
    try {
      window.localStorage.setItem(THEME_KEY, nextMode);
    } catch {
      // The active document can still use the selected mode when storage is blocked.
    }
  }, []);

  const cycleTheme = useCallback(() => {
    setMode((current) => {
      const next = THEME_MODES[(THEME_MODES.indexOf(current) + 1) % THEME_MODES.length];
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch {
        // Ignore storage failures.
      }
      return next;
    });
  }, []);

  return useMemo(
    () => ({ mode, resolvedDark, cycleTheme, setTheme }),
    [mode, resolvedDark, cycleTheme, setTheme],
  );
}
