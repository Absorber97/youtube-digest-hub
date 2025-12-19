"use client";

import { useState, useEffect, useCallback } from "react";
import {
  advancedSettingsSchema,
  DEFAULT_ADVANCED_SETTINGS,
  type AdvancedSettings,
} from "@/lib/ai/advanced-settings";

// Re-export for convenience
export type { AdvancedSettings };
export { DEFAULT_ADVANCED_SETTINGS as DEFAULT_SETTINGS };

const STORAGE_KEY = "craftie-advanced-settings";

export type SettingKey = keyof AdvancedSettings;

export interface SettingHighlight {
  key: SettingKey;
  suggestedValue?: number;
  message?: string;
}

export function useAdvancedSettings() {
  const [settings, setSettings] = useState<AdvancedSettings>(
    DEFAULT_ADVANCED_SETTINGS,
  );
  const [isLoaded, setIsLoaded] = useState(false);
  const [highlight, setHighlight] = useState<SettingHighlight | null>(null);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        const validated = advancedSettingsSchema.safeParse(parsed);
        if (validated.success) {
          // Intentional setState to initialize from localStorage
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setSettings(validated.data);
        }
      }
    } catch (error) {
      console.warn("Failed to load advanced settings:", error);
    }
    setIsLoaded(true);
  }, []);

  // Save to localStorage when settings change
  useEffect(() => {
    if (isLoaded) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      } catch (error) {
        console.warn("Failed to save advanced settings:", error);
      }
    }
  }, [settings, isLoaded]);

  const updateSetting = useCallback(
    <K extends SettingKey>(key: K, value: AdvancedSettings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const resetToDefaults = useCallback(() => {
    setSettings(DEFAULT_ADVANCED_SETTINGS);
  }, []);

  const highlightSetting = useCallback(
    (key: SettingKey, suggestedValue?: number, message?: string) => {
      setHighlight({ key, suggestedValue, message });
      // Auto-clear highlight after 10 seconds
      setTimeout(() => setHighlight(null), 10000);
    },
    [],
  );

  const clearHighlight = useCallback(() => {
    setHighlight(null);
  }, []);

  return {
    settings,
    isLoaded,
    highlight,
    updateSetting,
    resetToDefaults,
    highlightSetting,
    clearHighlight,
  };
}

// Error -> Setting mapping helper
export function getSettingForError(
  errorMessage: string,
): SettingHighlight | null {
  const lowerError = errorMessage.toLowerCase();

  if (lowerError.includes("timeout") || lowerError.includes("timed out")) {
    return {
      key: "timeoutMultiplier",
      suggestedValue: 2,
      message: "Try increasing the timeout multiplier",
    };
  }

  if (
    lowerError.includes("truncat") ||
    lowerError.includes("json") ||
    lowerError.includes("parse")
  ) {
    return {
      key: "maxOutputTokens",
      suggestedValue: 3000,
      message: "Try increasing the response length limit",
    };
  }

  if (
    lowerError.includes("rate limit") ||
    lowerError.includes("429") ||
    lowerError.includes("too many")
  ) {
    return {
      key: "concurrentRequests",
      suggestedValue: 2,
      message: "Try reducing parallel requests",
    };
  }

  if (lowerError.includes("chunk") || lowerError.includes("split")) {
    return {
      key: "chunkSize",
      suggestedValue: 1200,
      message: "Try smaller chunk sizes for reliability",
    };
  }

  if (lowerError.includes("translation") || lowerError.includes("failed")) {
    return {
      key: "failureThreshold",
      suggestedValue: 0.5,
      message: "Try increasing the failure tolerance",
    };
  }

  return null;
}
