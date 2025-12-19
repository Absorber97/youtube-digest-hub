import { z } from "zod";

/**
 * Advanced settings schema for AI processing configuration.
 * These settings allow users to tune performance, reliability, and cost tradeoffs.
 */
export const advancedSettingsSchema = z.object({
  // Performance settings
  timeoutMultiplier: z.number().min(1).max(3).default(1),
  maxOutputTokens: z.number().min(1000).max(4000).default(2000),

  // Chunking settings
  chunkSize: z.number().min(1000).max(2500).default(1500),
  concurrentRequests: z.number().min(2).max(6).default(4),

  // Reliability settings
  retryAttempts: z.number().min(1).max(5).default(2),
  failureThreshold: z.number().min(0.2).max(0.6).default(0.4),

  // Model behavior settings
  forceAllFeatures: z.boolean().default(false),
});

export type AdvancedSettings = z.infer<typeof advancedSettingsSchema>;

export const DEFAULT_ADVANCED_SETTINGS: AdvancedSettings = {
  timeoutMultiplier: 1.5, // More headroom by default
  maxOutputTokens: 3000, // Prevent truncation
  chunkSize: 1200, // Smaller = more reliable
  concurrentRequests: 3, // Less aggressive
  retryAttempts: 3, // More retries
  failureThreshold: 0.5, // More tolerant
  forceAllFeatures: false, // Respect model capabilities by default
};

/**
 * Parse and validate advanced settings, merging with defaults
 */
export function parseAdvancedSettings(
  input: Partial<AdvancedSettings> | undefined,
): AdvancedSettings {
  if (!input) {
    return DEFAULT_ADVANCED_SETTINGS;
  }

  const result = advancedSettingsSchema.safeParse({
    ...DEFAULT_ADVANCED_SETTINGS,
    ...input,
  });

  if (result.success) {
    return result.data;
  }

  console.warn(
    "[AdvancedSettings] Invalid settings, using defaults:",
    result.error,
  );
  return DEFAULT_ADVANCED_SETTINGS;
}
