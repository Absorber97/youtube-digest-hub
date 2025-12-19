"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import {
  type VisualMode,
  type VisualModeContextValue,
  VISUAL_MODE_FEATURES,
} from "./types";

const STORAGE_KEY = "visual-mode";

function getDefaultMode(): VisualMode {
  if (typeof window === "undefined") return "pro";
  
  // Check system preference for reduced motion
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return "basic";
  }
  
  // Mobile defaults to basic, desktop to pro
  return window.innerWidth < 768 ? "basic" : "pro";
}

function getStoredMode(): VisualMode | null {
  if (typeof window === "undefined") return null;
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === "pro" || stored === "basic") return stored;
  return null;
}

function storeMode(mode: VisualMode): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, mode);
}

const VisualModeContext = createContext<VisualModeContextValue | null>(null);

export function VisualModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<VisualMode>("pro");
  const [isHydrated, setIsHydrated] = useState(false);

  // Hydrate from localStorage or default on mount
  useEffect(() => {
    const stored = getStoredMode();
    const initialMode = stored ?? getDefaultMode();
    console.log("[VisualMode] Hydrated - mode:", initialMode, "stored:", stored);
    // Required for hydration safety - initial sync with browser preference/localStorage
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setModeState(initialMode);
    setIsHydrated(true);
  }, []);

  // Listen for system reduced-motion preference changes
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = (e: MediaQueryListEvent) => {
      // Only auto-switch if user hasn't manually set a preference
      if (!getStoredMode() && e.matches) {
        setModeState("basic");
      }
    };
    mediaQuery.addEventListener("change", handler);
    return () => mediaQuery.removeEventListener("change", handler);
  }, []);

  const setMode = useCallback((newMode: VisualMode) => {
    console.log("[VisualMode] Mode changed to:", newMode);
    setModeState(newMode);
    storeMode(newMode);
  }, []);

  const value = useMemo<VisualModeContextValue>(
    () => ({
      mode,
      setMode,
      isProMode: mode === "pro",
      isBasicMode: mode === "basic",
      features: VISUAL_MODE_FEATURES[mode],
    }),
    [mode, setMode]
  );

  // Prevent flash of wrong mode during hydration
  if (!isHydrated) {
    return null;
  }

  return (
    <VisualModeContext.Provider value={value}>
      {children}
    </VisualModeContext.Provider>
  );
}

export function useVisualMode(): VisualModeContextValue {
  const context = useContext(VisualModeContext);
  if (!context) {
    throw new Error("useVisualMode must be used within VisualModeProvider");
  }
  return context;
}

export function useVisualModeOptional(): VisualModeContextValue | null {
  return useContext(VisualModeContext);
}
