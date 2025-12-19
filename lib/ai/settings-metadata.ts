import {
  type AdvancedSettings,
  DEFAULT_ADVANCED_SETTINGS,
} from "./advanced-settings";

export interface SettingMetadata {
  label: string;
  description: string;
  helpText: string;
  icon: string;
  lowLabel?: string;
  highLabel?: string;
  recommendedFor?: string;
  options?: Array<{ value: number; label: string; desc: string }>;
}

export const SETTINGS_METADATA: Record<
  keyof AdvancedSettings,
  SettingMetadata
> = {
  timeoutMultiplier: {
    label: "Processing Speed",
    description: "How long to wait for AI responses",
    helpText:
      "Increase this if you see timeout errors. Higher values are slower but more reliable for long videos.",
    icon: "⏱️",
    lowLabel: "Fast (may timeout)",
    highLabel: "Patient (reliable)",
    recommendedFor: "Long videos (30+ min), slow internet",
  },
  maxOutputTokens: {
    label: "Response Detail",
    description: "How much detail AI can include",
    helpText:
      "Increase if summaries seem cut off or action items are missing. Higher values cost slightly more.",
    icon: "📝",
    lowLabel: "Brief",
    highLabel: "Detailed",
    recommendedFor: "Complex videos with many topics",
  },
  chunkSize: {
    label: "Translation Reliability",
    description: "How text is split for translation",
    helpText:
      "Smaller chunks are more reliable but slower. Increase for faster translation if you have stable internet.",
    icon: "🔄",
    lowLabel: "Reliable (slower)",
    highLabel: "Fast (may fail)",
    recommendedFor: "Unreliable connections, long videos",
  },
  concurrentRequests: {
    label: "Parallel Speed",
    description: "Number of parallel AI requests",
    helpText:
      "More requests = faster, but may hit rate limits. Reduce if you see '429 Too Many Requests' errors.",
    icon: "⚡",
    recommendedFor: "Rate limit errors (429)",
    options: [
      { value: 2, label: "Careful", desc: "Avoid rate limits" },
      { value: 3, label: "Balanced", desc: "Good default" },
      { value: 4, label: "Fast", desc: "Quick processing" },
      { value: 5, label: "Aggressive", desc: "May hit limits" },
      { value: 6, label: "Maximum", desc: "Risk rate limits" },
    ],
  },
  retryAttempts: {
    label: "Retry on Failure",
    description: "How many times to retry failed chunks",
    helpText:
      "More retries = more reliable but slower. Useful for flaky connections.",
    icon: "🔁",
    options: [
      { value: 1, label: "1 retry", desc: "Fast, less reliable" },
      { value: 2, label: "2 retries", desc: "Balanced" },
      { value: 3, label: "3 retries", desc: "Recommended" },
      { value: 4, label: "4 retries", desc: "Very reliable" },
      { value: 5, label: "5 retries", desc: "Maximum reliability" },
    ],
  },
  failureThreshold: {
    label: "Error Tolerance",
    description: "How many failures before giving up",
    helpText:
      "Higher = continue even with some failures. Lower = stop early if problems occur.",
    icon: "🛡️",
    lowLabel: "Strict (stop early)",
    highLabel: "Tolerant (keep going)",
  },
  forceAllFeatures: {
    label: "Force All Features",
    description: "Enable action items & translation for all models",
    helpText:
      "By default, action items and multi-language are only enabled for GPT-5.2. Turn this on to unlock these features for all models (may reduce quality with smaller models).",
    icon: "🔓",
    recommendedFor: "Advanced users who want full control",
  },
};

export type PresetKey = "safe" | "balanced" | "fast";

export interface SettingPreset {
  name: string;
  description: string;
  values: AdvancedSettings;
}

export const SETTING_PRESETS: Record<PresetKey, SettingPreset> = {
  safe: {
    name: "🛡️ Safe",
    description: "Best for long videos or slow connections",
    values: {
      timeoutMultiplier: 2,
      maxOutputTokens: 3500,
      chunkSize: 1000,
      concurrentRequests: 2,
      retryAttempts: 4,
      failureThreshold: 0.5,
      forceAllFeatures: false,
    },
  },
  balanced: {
    name: "⚖️ Balanced",
    description: "Good for most videos (recommended)",
    values: DEFAULT_ADVANCED_SETTINGS,
  },
  fast: {
    name: "⚡ Fast",
    description: "Quick processing, may fail on long videos",
    values: {
      timeoutMultiplier: 1,
      maxOutputTokens: 2000,
      chunkSize: 1800,
      concurrentRequests: 5,
      retryAttempts: 2,
      failureThreshold: 0.3,
      forceAllFeatures: false,
    },
  },
};

/**
 * Detect which preset matches the current settings (if any)
 */
export function detectActivePreset(
  settings: AdvancedSettings,
): PresetKey | null {
  for (const [key, preset] of Object.entries(SETTING_PRESETS)) {
    const matches = Object.entries(preset.values).every(
      ([k, v]) => settings[k as keyof AdvancedSettings] === v,
    );
    if (matches) return key as PresetKey;
  }
  return null;
}
