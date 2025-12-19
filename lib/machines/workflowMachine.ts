import { createMachine, assign } from "xstate";
import type { AIProvider, AIMode } from "@/lib/ai-keys-storage";
import type { AdvancedSettings } from "@/lib/ai/advanced-settings";

// Types
export interface VideoPreview {
  title: string;
  channel: string;
  thumbnail: string;
  duration?: string | null;
  originalLanguage?: string | null;
  originalLanguageName?: string | null;
  transcriptSupported?: boolean;
  isShort?: boolean; // YouTube Shorts detection
}

export interface ProcessingStep {
  id: string;
  label: string;
  status: "pending" | "active" | "completed" | "error";
  detail?: string;
}

export interface CopyPrompt {
  id: string;
  title: string;
  description: string;
  content: string;
  estimatedTokens: number;
}

export interface ProcessingResult {
  success: boolean;
  craftLink?: string;
  copyPrompts?: CopyPrompt[]; // Legacy: manual prompts
  mcpPrompts?: CopyPrompt[]; // NEW: Array of focused MCP prompts
  mcpPrompt?: CopyPrompt; // Legacy: single unified MCP prompt
  manualPrompts?: CopyPrompt[]; // Manual prompts (TLDR, Summary, Translation with embedded transcript)
  craftMcpUrl?: string; // MCP server URL (e.g., https://mcp.craft.do/links/xxx/mcp)
  usageReport?: {
    totalInputTokens: number;
    totalOutputTokens: number;
    estimatedCost: number;
  };
}

export interface CraftDocument {
  id: string;
  title: string;
  isDeleted: boolean;
}

export interface WorkflowConfig {
  craftApiKey: string;
  craftConnectionUrl: string;
  craftDocuments: CraftDocument[];
  craftSelectedDocumentId: string | null;
  aiProvider: AIProvider | null;
  aiApiKey: string;
  selectedModel: string;
  outputLanguage: string;
  aiEnabled: boolean;
  aiMode: AIMode; // NEW: "byok" | "existing" for dual-mode selection
  aiSummaryEnabled: boolean; // Controls TLDR + AI Summary generation
  actionItemsEnabled: boolean;
  multiLanguageEnabled: boolean;
  advancedSettings: AdvancedSettings;
}

export interface WorkflowContext {
  youtubeUrl: string;
  videoPreview: VideoPreview | null;
  isValidatingUrl: boolean;
  config: WorkflowConfig;
  isConfigDialogOpen: boolean;
  processingSteps: ProcessingStep[];
  result: ProcessingResult | null;
  error: string | null;
  streamingTldr: string;
  sectionFocus: string | null;
}

// Events
export type WorkflowEvent =
  | { type: "SET_URL"; url: string }
  | { type: "URL_VALIDATED"; preview: VideoPreview }
  | { type: "URL_INVALID"; error: string }
  | { type: "URL_VALIDATING" }
  | { type: "OPEN_CONFIG" }
  | { type: "CLOSE_CONFIG" }
  | { type: "UPDATE_CONFIG"; config: Partial<WorkflowConfig> }
  | { type: "START_PROCESS" }
  | { type: "PROCESS_PROGRESS"; steps: ProcessingStep[] }
  | { type: "PROCESS_STREAMING"; tldr?: string; sectionFocus?: string }
  | { type: "PROCESS_COMPLETE"; result: ProcessingResult }
  | { type: "PROCESS_ERROR"; error: string }
  | { type: "RETRY" }
  | { type: "CREATE_ANOTHER" }
  | { type: "DISMISS_ERROR" };

// Default config
export const defaultConfig: WorkflowConfig = {
  craftApiKey: "",
  craftConnectionUrl: "",
  craftDocuments: [],
  craftSelectedDocumentId: null,
  aiProvider: null,
  aiApiKey: "",
  selectedModel: "",
  outputLanguage: "en",
  aiEnabled: true,
  aiMode: "existing", // Default to "existing" (Copy & Paste mode) for new users
  aiSummaryEnabled: true, // Default ON - core feature
  actionItemsEnabled: false,
  multiLanguageEnabled: false,
  advancedSettings: {
    timeoutMultiplier: 1.5,
    maxOutputTokens: 3000,
    chunkSize: 1200,
    concurrentRequests: 3,
    retryAttempts: 3,
    failureThreshold: 0.5,
    forceAllFeatures: false,
  },
};

// Initial context
const initialContext: WorkflowContext = {
  youtubeUrl: "",
  videoPreview: null,
  isValidatingUrl: false,
  config: defaultConfig,
  isConfigDialogOpen: false,
  processingSteps: [],
  result: null,
  error: null,
  streamingTldr: "",
  sectionFocus: null,
};

// Guards
const guards = {
  isConfigValid: ({ context }: { context: WorkflowContext }) => {
    const { config } = context;
    // Craft connection URL is always required
    if (!config.craftConnectionUrl) return false;
    // If AI is enabled, we need an AI provider and key
    if (config.aiEnabled) {
      return !!config.aiProvider && !!config.aiApiKey;
    }
    return true;
  },
  hasPreview: ({ context }: { context: WorkflowContext }) =>
    !!context.videoPreview,
  hasUrl: ({ context }: { context: WorkflowContext }) =>
    !!context.youtubeUrl.trim(),
};

// Actions - Using WorkflowContext type for proper inference
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const actions: Record<string, any> = {
  setUrl: assign({
    youtubeUrl: ({ event }) => {
      if (event.type === "SET_URL") return event.url;
      return "";
    },
    videoPreview: null,
    error: null,
  }),

  setValidating: assign({
    isValidatingUrl: true,
  }),

  setPreview: assign({
    videoPreview: ({ event }) => {
      if (event.type === "URL_VALIDATED") return event.preview;
      return null;
    },
    isValidatingUrl: false,
    error: null,
  }),

  setUrlError: assign({
    error: ({ event }) => {
      if (event.type === "URL_INVALID") return event.error;
      return "Invalid URL";
    },
    isValidatingUrl: false,
    videoPreview: null,
  }),

  openConfigDialog: assign({
    isConfigDialogOpen: true,
  }),

  closeConfigDialog: assign({
    isConfigDialogOpen: false,
  }),

  updateConfig: assign({
    config: ({ context, event }) => {
      if (event.type === "UPDATE_CONFIG") {
        return { ...context.config, ...event.config };
      }
      return context.config;
    },
  }),

  clearError: assign({
    error: null,
  }),

  setError: assign({
    error: ({ event }) => {
      if (event.type === "PROCESS_ERROR") return event.error;
      return "An error occurred";
    },
  }),

  updateProgress: assign({
    processingSteps: ({ event }) => {
      if (event.type === "PROCESS_PROGRESS") return event.steps;
      return [];
    },
  }),

  updateStreaming: assign({
    streamingTldr: ({ context, event }) => {
      if (event.type === "PROCESS_STREAMING" && event.tldr !== undefined) {
        return event.tldr;
      }
      return context.streamingTldr;
    },
    sectionFocus: ({ context, event }) => {
      if (
        event.type === "PROCESS_STREAMING" &&
        event.sectionFocus !== undefined
      ) {
        return event.sectionFocus;
      }
      return context.sectionFocus;
    },
  }),

  setResult: assign({
    result: ({ event }) => {
      if (event.type === "PROCESS_COMPLETE") return event.result;
      return null;
    },
  }),

  resetForNewVideo: assign({
    youtubeUrl: "",
    videoPreview: null,
    isValidatingUrl: false,
    processingSteps: [],
    result: null,
    error: null,
    streamingTldr: "",
    sectionFocus: null,
    // NOTE: config is PRESERVED
  }),

  dismissError: assign({
    error: null,
  }),
};

// Create the machine
export const workflowMachine = createMachine({
  id: "craftieWorkflow",
  initial: "idle",
  context: initialContext,
  states: {
    idle: {
      on: {
        SET_URL: {
          actions: "setUrl",
        },
        URL_VALIDATING: {
          target: "validating",
          actions: "setValidating",
        },
        URL_VALIDATED: {
          target: "ready",
          actions: "setPreview",
        },
        URL_INVALID: {
          actions: "setUrlError",
        },
        OPEN_CONFIG: {
          actions: "openConfigDialog",
        },
        CLOSE_CONFIG: {
          actions: "closeConfigDialog",
        },
        UPDATE_CONFIG: {
          actions: "updateConfig",
        },
      },
    },

    validating: {
      on: {
        URL_VALIDATED: {
          target: "ready",
          actions: "setPreview",
        },
        URL_INVALID: {
          target: "idle",
          actions: "setUrlError",
        },
        SET_URL: {
          target: "idle",
          actions: "setUrl",
        },
        OPEN_CONFIG: {
          actions: "openConfigDialog",
        },
        CLOSE_CONFIG: {
          actions: "closeConfigDialog",
        },
        UPDATE_CONFIG: {
          actions: "updateConfig",
        },
      },
    },

    ready: {
      on: {
        SET_URL: {
          target: "idle",
          actions: "setUrl",
        },
        URL_VALIDATING: {
          target: "validating",
          actions: "setValidating",
        },
        URL_VALIDATED: {
          actions: "setPreview",
        },
        URL_INVALID: {
          target: "idle",
          actions: "setUrlError",
        },
        OPEN_CONFIG: {
          actions: "openConfigDialog",
        },
        CLOSE_CONFIG: {
          actions: "closeConfigDialog",
        },
        UPDATE_CONFIG: {
          actions: "updateConfig",
        },
        START_PROCESS: [
          {
            target: "processing",
            guard: "isConfigValid",
          },
          // If config invalid, stay in ready (toast will be shown by component)
        ],
      },
    },

    processing: {
      entry: "clearError",
      on: {
        PROCESS_PROGRESS: {
          actions: "updateProgress",
        },
        PROCESS_STREAMING: {
          actions: "updateStreaming",
        },
        PROCESS_COMPLETE: {
          target: "complete",
          actions: "setResult",
        },
        PROCESS_ERROR: {
          target: "error",
          actions: "setError",
        },
      },
    },

    complete: {
      on: {
        CREATE_ANOTHER: {
          target: "idle",
          actions: "resetForNewVideo",
        },
        OPEN_CONFIG: {
          actions: "openConfigDialog",
        },
        CLOSE_CONFIG: {
          actions: "closeConfigDialog",
        },
        UPDATE_CONFIG: {
          actions: "updateConfig",
        },
      },
    },

    error: {
      on: {
        RETRY: {
          target: "processing",
          actions: "clearError",
        },
        OPEN_CONFIG: {
          actions: "openConfigDialog",
        },
        CLOSE_CONFIG: {
          actions: "closeConfigDialog",
        },
        UPDATE_CONFIG: {
          actions: "updateConfig",
        },
        SET_URL: {
          target: "idle",
          actions: "setUrl",
        },
        URL_VALIDATING: {
          target: "validating",
          actions: "setValidating",
        },
        CREATE_ANOTHER: {
          target: "idle",
          actions: "resetForNewVideo",
        },
        DISMISS_ERROR: {
          actions: "dismissError",
        },
      },
    },
  },
}).provide({
  guards,
  actions,
});

// Helper to check if config is valid (for use in components)
export function isConfigValid(config: WorkflowConfig): boolean {
  if (!config.craftConnectionUrl) return false;
  if (config.aiEnabled) {
    return !!config.aiProvider && !!config.aiApiKey;
  }
  return true;
}

// Helper to get config validation message
export function getConfigValidationMessage(
  config: WorkflowConfig,
): string | null {
  if (!config.craftConnectionUrl) {
    return "Craft connection URL is required";
  }
  if (config.aiEnabled && !config.aiProvider) {
    return "Select an AI provider to enable AI features";
  }
  if (config.aiEnabled && !config.aiApiKey) {
    return "AI API key is required for AI features";
  }
  return null;
}
