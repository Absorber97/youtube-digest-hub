import { createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createAnthropic } from "@ai-sdk/anthropic";

export type AIProvider = "openai" | "google" | "anthropic";

export interface AIConfig {
  provider: AIProvider;
  apiKey: string;
  model?: string;
}

// Context limits in characters (~4 chars per token)
// Reserve space for system prompt + output
const CONTEXT_LIMITS: Record<string, number> = {
  // OpenAI GPT-5 Series (400K tokens = ~1.6M chars)
  "gpt-5.2": 1600000,
  "gpt-5-mini": 500000,

  // Google Gemini 3 Series (1M tokens = ~4M chars)
  "gemini-3-pro-preview": 4000000,
  "gemini-3-flash-preview": 4000000,

  // Anthropic Claude 4.5 Series (200K tokens = ~800K chars)
  "claude-sonnet-4-5-20250929": 800000,
  "claude-haiku-4-5-20251001": 800000,

  // Default for unknown models
  default: 100000,
};

// Default models per provider (best model first)
const DEFAULT_MODELS: Record<AIProvider, string> = {
  openai: "gpt-5.2",
  google: "gemini-3-flash-preview",
  anthropic: "claude-sonnet-4-5-20250929",
};

// Model capabilities for logging and validation
const MODEL_CAPABILITIES: Record<string, {
  thinking?: boolean;
  reasoning?: boolean;
  structuredOutput: boolean;
  maxOutputTokens: number;
}> = {
  "gemini-3-pro-preview": { thinking: true, structuredOutput: true, maxOutputTokens: 65536 },
  "gemini-3-flash-preview": { thinking: true, structuredOutput: true, maxOutputTokens: 65536 },
  "gpt-5.2": { reasoning: true, structuredOutput: true, maxOutputTokens: 32768 },
  "gpt-5-mini": { reasoning: false, structuredOutput: true, maxOutputTokens: 16384 },
  "claude-sonnet-4-5-20250929": { reasoning: true, structuredOutput: true, maxOutputTokens: 8192 },
  "claude-haiku-4-5-20251001": { reasoning: false, structuredOutput: true, maxOutputTokens: 8192 },
};

/**
 * Get context limit for a specific model (in characters)
 */
export function getContextLimit(model?: string): number {
  if (!model) return CONTEXT_LIMITS["default"];

  // Check for exact match
  if (CONTEXT_LIMITS[model]) {
    return CONTEXT_LIMITS[model];
  }

  // Check for partial match (e.g., 'gpt-4o' matches 'gpt-4o-2024-08-06')
  for (const [key, limit] of Object.entries(CONTEXT_LIMITS)) {
    if (model.includes(key) || key.includes(model)) {
      return limit;
    }
  }

  return CONTEXT_LIMITS["default"];
}

/**
 * Get the default model for a provider
 */
export function getDefaultModel(provider: AIProvider): string {
  return DEFAULT_MODELS[provider];
}

/**
 * Get environment variable key for a provider
 */
function getEnvKey(provider: AIProvider): string | undefined {
  const keys: Record<AIProvider, string | undefined> = {
    openai: process.env.OPENAI_API_KEY,
    google: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    anthropic: process.env.ANTHROPIC_API_KEY,
  };
  return keys[provider];
}

/**
 * Get environment variable name for a provider (for error messages)
 */
export function getEnvVarName(provider: AIProvider): string {
  const names: Record<AIProvider, string> = {
    openai: "OPENAI_API_KEY",
    google: "GOOGLE_GENERATIVE_AI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
  };
  return names[provider];
}

/**
 * Get provider-specific options for AI calls based on model and video complexity
 * 
 * NOTE: thinkingConfig is NOT used for Google/Gemini because it's incompatible
 * with structured outputs (streamObject/generateObject). Using thinkingConfig
 * with JSON schema causes the API to hang indefinitely.
 * See: https://stackoverflow.com/questions/79629461
 */
export function getProviderOptions(
  provider: AIProvider,
  model: string,
  videoMinutes: number,
): { openai: { reasoningEffort: string } } | undefined {
  const isComplexVideo = videoMinutes > 30;

  // Log configuration being applied
  const complexity = isComplexVideo ? "COMPLEX" : "SIMPLE";
  console.log(`[AI:CONFIG] Provider: ${provider}, Model: ${model || "default"}`);
  console.log(`[AI:CONFIG] Video: ${videoMinutes.toFixed(1)}min (${complexity})`);

  // OpenAI GPT-5.2 supports reasoningEffort with structured outputs
  if (provider === "openai" && model === "gpt-5.2") {
    const options = {
      openai: {
        reasoningEffort: isComplexVideo ? "high" : "medium",
      },
    };
    console.log(`[AI:CONFIG] Options: ${JSON.stringify(options)}`);
    return options;
  }

  // Google/Gemini: DON'T use thinkingConfig with structured outputs
  // It causes the API to hang indefinitely
  // Gemini 3 models have strong reasoning built-in without explicit config
  console.log(`[AI:CONFIG] Options: none (structured output mode)`);
  return undefined;
}

/**
 * Create an AI model instance for the specified provider
 * Falls back to environment variables if no API key is provided
 */
export function createAIModel(config: AIConfig) {
  const { provider, apiKey, model } = config;

  // Use provided key OR fall back to environment variable
  const effectiveKey = apiKey || getEnvKey(provider);

  if (!effectiveKey) {
    throw new Error(
      `No API key for ${provider}. Set ${getEnvVarName(provider)} environment variable or provide key in UI.`,
    );
  }

  const selectedModel = model || DEFAULT_MODELS[provider];

  // Log model creation with capabilities
  console.log(`[AI:INIT] Provider: ${provider}, Model: ${selectedModel}, HasKey: ${!!effectiveKey}`);
  
  const caps = MODEL_CAPABILITIES[selectedModel];
  if (caps) {
    const thinkingCapable = caps.thinking || caps.reasoning || false;
    console.log(`[AI:MODEL] ${selectedModel} Capabilities:`);
    console.log(`[AI:MODEL]   Thinking/Reasoning: ${thinkingCapable}`);
    console.log(`[AI:MODEL]   Structured Output: ${caps.structuredOutput}`);
    console.log(`[AI:MODEL]   Max Output Tokens: ${caps.maxOutputTokens}`);
  } else {
    console.log(`[AI:MODEL] ${selectedModel}: Unknown model - no capability info`);
  }

  switch (provider) {
    case "openai":
      return createOpenAI({ apiKey: effectiveKey })(selectedModel);

    case "google":
      return createGoogleGenerativeAI({ apiKey: effectiveKey })(selectedModel);

    case "anthropic":
      return createAnthropic({ apiKey: effectiveKey })(selectedModel);

    default:
      throw new Error(`Unsupported AI provider: ${provider}`);
  }
}
