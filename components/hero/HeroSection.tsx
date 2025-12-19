"use client";

import { useEffect, useCallback, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useMachine } from "@xstate/react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";

import {
  AnimatedLogo,
  type WorkflowState as LogoWorkflowState,
} from "./AnimatedLogo";
import { HeroTagline } from "./HeroTagline";
import { YouTubeInputHero } from "./YouTubeInputHero";
import { ConfigButton } from "./ConfigButton";
import { Skeleton } from "@/components/ui/skeleton";

// Dynamic imports for step components - reduces initial bundle
const VideoConfigStep = dynamic(() =>
  import("./steps/VideoConfigStep").then((mod) => mod.VideoConfigStep),
);
const ProcessingStep = dynamic(() =>
  import("./steps/ProcessingStep").then((mod) => mod.ProcessingStep),
);
const ResultsStep = dynamic(() =>
  import("./steps/ResultsStep").then((mod) => mod.ResultsStep),
);

// Dynamic import for ConfigDialog - only loaded when settings opened
const ConfigDialog = dynamic(() =>
  import("./ConfigDialog").then((mod) => mod.ConfigDialog),
);
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogMedia,
} from "@/components/ui/alert-dialog";
import { HugeiconsIcon } from "@hugeicons/react";
import { AiCloud01Icon, GlobeIcon } from "@hugeicons-pro/core-solid-rounded";
import { useVisualModeOptional } from "@/lib/visual-mode";

import {
  workflowMachine,
  isConfigValid,
  type WorkflowConfig,
  type VideoPreview,
} from "@/lib/machines/workflowMachine";
import { getApiKey, getAiMode, type AIProvider } from "@/lib/ai-keys-storage";
import { getDefaultModelForProvider } from "@/lib/ai/models";
import { DEFAULT_ADVANCED_SETTINGS } from "@/lib/ai/advanced-settings";
import { loadAiDefaults } from "@/lib/ai/defaults-storage";
import { useProcessStream } from "@/hooks/useProcessStream";
import { buildSteps } from "@/lib/process-steps";
import { getLanguageByCode } from "@/lib/languages";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";

interface HeroSectionProps {
  showWelcome?: boolean;
  hideLogoForIntro?: boolean;
}

export function HeroSection({
  showWelcome = false,
  hideLogoForIntro = false,
}: HeroSectionProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const urlDebounceRef = useRef<NodeJS.Timeout | null>(null);
  
  // Ref to track activeStep changes for logging
  const lastActiveStepRef = useRef<string | null>(null);
  
  // Ref for deferred URL validation (when config not ready yet)
  const pendingUrlRef = useRef<string | null>(null);
  
  // Config loading state - prevents race condition with paste validation
  const [isConfigReady, setIsConfigReady] = useState(false);

  // Visual mode - skip layout animations in basic mode
  const visualMode = useVisualModeOptional();
  const skipLayoutAnimations = visualMode?.isBasicMode ?? false;

  // Initialize XState machine
  const [state, send] = useMachine(workflowMachine);

  // API key confirmation dialog state
  const [showNoApiKeyDialog, setShowNoApiKeyDialog] = useState(false);
  
  // Same language confirmation dialog state (multi-language enabled but same as detected)
  const [showSameLanguageDialog, setShowSameLanguageDialog] = useState(false);

  // Sound feedback
  const { playSuccess, playError, playProcessStart, playValidate } =
    useSoundFeedback();

  // Process stream hook for actual video processing
  const {
    processVideo,
    steps: processingSteps,
    isProcessing,
    error: processError,
    aiError,
    streamingTldr,
    sectionFocus,
    translationFocus,
    streamingAiSummary,
    craftProgress,
    tierProgress,
    usageReport,
    reset: resetStream,
  } = useProcessStream();

  // Show toast when AI error occurs (quota, auth, timeout, etc.)
  useEffect(() => {
    if (aiError) {
      const toastOptions: Parameters<typeof toast.error>[1] = {
        duration: aiError.recoverable ? 10000 : 6000,
        description: aiError.recoverable 
          ? aiError.retryAfterMs 
            ? `You can try again in ${Math.ceil(aiError.retryAfterMs / 1000)} seconds.`
            : "You can try again shortly."
          : undefined,
      };

      if (aiError.errorType === "quota" || aiError.errorType === "rate_limit") {
        toast.error("Rate Limit Exceeded", {
          ...toastOptions,
          description: "API quota exceeded. Please wait 1-2 minutes before trying again.",
        });
      } else if (aiError.errorType === "auth") {
        toast.error("Authentication Failed", {
          ...toastOptions,
          description: "Your API key is invalid. Please check your settings.",
        });
      } else if (aiError.errorType === "timeout") {
        toast.error("Request Timed Out", {
          ...toastOptions,
          description: "Try a shorter video or increase timeout in advanced settings.",
        });
      } else {
        toast.error("Processing Failed", {
          ...toastOptions,
          description: aiError.message,
        });
      }
    }
  }, [aiError]);

  // Load saved config on mount
  useEffect(() => {
    const openaiKey = getApiKey("openai") || "";
    const googleKey = getApiKey("google") || "";
    const anthropicKey = getApiKey("anthropic") || "";
    
    // Load Craft settings from localStorage
    const craftSettings = JSON.parse(localStorage.getItem("craftie_craft_settings") || "{}");
    const craftConnectionUrl = craftSettings.connectionUrl || "";
    const craftDocuments = craftSettings.cachedDocuments || [];
    const craftSelectedDocumentId = craftSettings.selectedDocumentId || null;
    
    console.log("[HeroSection] Loaded Craft settings:", {
      connectionUrl: craftConnectionUrl ? "configured" : "empty",
      documentsCount: craftDocuments.length,
      selectedDocumentId: craftSelectedDocumentId,
    });

    const defaults = loadAiDefaults();

    const availableProviders: AIProvider[] = [];
    if (googleKey) availableProviders.push("google");
    if (openaiKey) availableProviders.push("openai");
    if (anthropicKey) availableProviders.push("anthropic");

    // Determine which provider to use (prefer stored default, then available providers)
    let aiProvider: AIProvider | null = null;
    if (defaults.defaultProvider && availableProviders.includes(defaults.defaultProvider)) {
      aiProvider = defaults.defaultProvider;
    } else if (googleKey) {
      aiProvider = "google";
    } else if (openaiKey) {
      aiProvider = "openai";
    } else if (anthropicKey) {
      aiProvider = "anthropic";
    }
    
    console.log("[HeroSection] Provider selection:", {
      availableProviders,
      savedDefault: defaults.defaultProvider,
      selectedProvider: aiProvider,
    });

    const aiApiKey = aiProvider
      ? (getApiKey(aiProvider) || "")
      : "";

    const selectedModel = aiProvider
      ? defaults.defaultModels[aiProvider] || getDefaultModelForProvider(aiProvider)
      : "";

    // Auto-disable AI features if no API keys configured
    const hasAiKeys = !!(googleKey || openaiKey || anthropicKey);
    
    // Load saved AI mode preference
    const savedAiMode = getAiMode();

    send({
      type: "UPDATE_CONFIG",
      config: {
        craftApiKey: "", // Legacy, no longer used
        craftConnectionUrl,
        craftDocuments,
        craftSelectedDocumentId,
        aiProvider,
        aiApiKey,
        selectedModel,
        outputLanguage: "en",
        aiEnabled: hasAiKeys,
        aiMode: savedAiMode, // Load saved AI mode preference
        aiSummaryEnabled: true, // Default ON - core feature
        actionItemsEnabled: false,
        multiLanguageEnabled: false,
        advancedSettings: DEFAULT_ADVANCED_SETTINGS,
      },
    });
    
    // Mark config as ready AFTER state update is dispatched
    setIsConfigReady(true);
    console.log("[HeroSection] Config loaded and ready");
  }, [send]);

  // NOTE: Removed auto-save of AI defaults here.
  // Defaults are now only saved explicitly via ConfigDialog "Set as Default" toggle.

  // Save Craft settings to localStorage when they change
  useEffect(() => {
    const { craftConnectionUrl, craftDocuments, craftSelectedDocumentId } = state.context.config;
    if (craftConnectionUrl) {
      localStorage.setItem(
        "craftie_craft_settings",
        JSON.stringify({
          connectionUrl: craftConnectionUrl,
          cachedDocuments: craftDocuments,
          selectedDocumentId: craftSelectedDocumentId,
          lastFetchedAt: Date.now(),
        }),
      );
    }
  }, [state.context.config.craftConnectionUrl, state.context.config.craftDocuments, state.context.config.craftSelectedDocumentId]);

  // Validate URL with debounce
  const validateUrl = useCallback(
    async (url: string) => {
      console.log("[HeroSection] validateUrl START:", {
        url: url?.slice(0, 60),
        timestamp: Date.now(),
      });
      
      // Check if it's a YouTube URL first
      const isYouTubeUrl = /youtube\.com|youtu\.be/i.test(url);

      if (!isYouTubeUrl) {
        console.log("[HeroSection] validateUrl REJECTED: not a YouTube URL");
        send({
          type: "URL_INVALID",
          error: "Only YouTube links are supported",
        });
        return;
      }

      const videoIdMatch = url.match(
        /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([^&\n?#]+)/,
      );

      if (!videoIdMatch) {
        console.log("[HeroSection] validateUrl REJECTED: invalid format, url:", url);
        send({ type: "URL_INVALID", error: "Invalid YouTube URL format" });
        return;
      }
      console.log("[HeroSection] validateUrl ACCEPTED: videoId =", videoIdMatch[1]);

      send({ type: "URL_VALIDATING" });

      try {
        console.log("[HeroSection] Fetching /api/preview...");
        const res = await fetch(`/api/preview?url=${encodeURIComponent(url)}`);
        console.log("[HeroSection] /api/preview response:", {
          status: res.status,
          ok: res.ok,
        });
        
        if (res.ok) {
          const preview: VideoPreview = await res.json();
          console.log("[HeroSection] Preview received:", {
            title: preview.title?.slice(0, 30),
            originalLanguage: preview.originalLanguage,
            originalLanguageName: preview.originalLanguageName,
          });
          send({ type: "URL_VALIDATED", preview });
          playValidate(); // Play validate sound on successful URL validation

          // Auto-select output language based on detected language
          if (preview.originalLanguage) {
            console.log("[HeroSection] Auto-setting outputLanguage to:", preview.originalLanguage);
            const detectedLang = getLanguageByCode(preview.originalLanguage);
            if (detectedLang) {
              send({
                type: "UPDATE_CONFIG",
                config: { outputLanguage: preview.originalLanguage },
              });
            }
          }
        } else {
          console.log("[HeroSection] /api/preview failed:", res.status);
          send({ type: "URL_INVALID", error: "Failed to load video preview" });
        }
      } catch (error) {
        console.error("[HeroSection] /api/preview FAILED:", error);
        send({ type: "URL_INVALID", error: "Failed to load video preview" });
      }
    },
    [send, playValidate],
  );

  // Handle URL change - just store it, no auto-validation
  const handleUrlChange = useCallback(
    (url: string) => {
      send({ type: "SET_URL", url });
      // Clear any pending validation
      if (urlDebounceRef.current) {
        clearTimeout(urlDebounceRef.current);
      }
    },
    [send],
  );

  // Manual validation trigger - accepts optional url for direct paste validation
  const handleValidateUrl = useCallback((pastedUrl?: string) => {
    const { craftConnectionUrl } = state.context.config;
    // Use pasted URL if provided, otherwise use state
    const url = pastedUrl || state.context.youtubeUrl;
    
    console.log("[HeroSection] handleValidateUrl called:", {
      url: url?.slice(0, 50),
      craftConnectionUrl: !!craftConnectionUrl,
      isConfigReady,
    });
    
    // Defer validation if config not ready yet (race condition fix)
    if (!isConfigReady) {
      console.log("[HeroSection] Config not ready, deferring validation for:", url?.slice(0, 50));
      pendingUrlRef.current = url;
      return;
    }
    
    // If Craft isn't configured, don't validate
    if (!craftConnectionUrl) {
      console.log("[HeroSection] Craft not configured, blocking URL validation");
      return;
    }
    
    if (url.trim()) {
      validateUrl(url);
    }
  }, [state.context.config, state.context.youtubeUrl, validateUrl, isConfigReady]);

  // Retry deferred validation when config becomes ready
  useEffect(() => {
    if (isConfigReady && pendingUrlRef.current) {
      const pendingUrl = pendingUrlRef.current;
      pendingUrlRef.current = null;
      
      const { craftConnectionUrl } = state.context.config;
      console.log("[HeroSection] Retrying deferred validation:", {
        url: pendingUrl?.slice(0, 50),
        craftConnectionUrl: !!craftConnectionUrl,
      });
      
      if (craftConnectionUrl && pendingUrl.trim()) {
        validateUrl(pendingUrl);
      }
    }
  }, [isConfigReady, state.context.config, validateUrl]);

  // Actually execute the video processing
  const executeProcess = useCallback(async () => {
    const { config, videoPreview, youtubeUrl } = state.context;

    console.log("[HeroSection] Sending START_PROCESS, config valid:", !!config.craftConnectionUrl);
    send({ type: "START_PROCESS" });
    playProcessStart(); // Play process start sound

    const metadataOnly = videoPreview?.transcriptSupported === false;
    
    // Determine if we should use AI based on mode selection
    // BYOK mode + has API key + AI enabled = use AI
    // "existing" mode OR no API key = AI-free mode (copy prompts)
    const shouldUseAI = 
      config.aiMode === "byok" &&
      config.aiEnabled &&
      !metadataOnly &&
      !!config.aiApiKey &&
      !!config.aiProvider;
    
    const aiEnabledWithKey = shouldUseAI;
    const needsTranslation =
      aiEnabledWithKey &&
      config.multiLanguageEnabled &&
      config.outputLanguage !== "en";

    const outputLangInfo = getLanguageByCode(config.outputLanguage);

    const initialSteps = buildSteps({
      metadataOnly,
      aiEnabled: aiEnabledWithKey,
      needsTranslation,
      outputLanguageName: outputLangInfo?.name,
      actionItemsEnabled: config.actionItemsEnabled, // Allow Action Items in Prompt Mode
    });

    const result = await processVideo(
      {
        youtubeUrl,
        craftConnectionUrl: config.craftConnectionUrl,
        craftDocumentId: config.craftSelectedDocumentId || "",
        aiProvider: metadataOnly
          ? undefined
          : aiEnabledWithKey
            ? config.aiProvider || undefined
            : undefined,
        aiApiKey: metadataOnly
          ? undefined
          : aiEnabledWithKey
            ? config.aiApiKey
            : undefined,
        aiModel: metadataOnly
          ? undefined
          : aiEnabledWithKey
            ? config.selectedModel
            : undefined,
        outputLanguage: config.multiLanguageEnabled
          ? config.outputLanguage
          : "en",
        metadataOnly,
        aiFreeMode: !aiEnabledWithKey && !metadataOnly, // True when "existing" mode or no API key
        aiSummaryEnabled: config.aiSummaryEnabled,
        actionItemsEnabled: config.actionItemsEnabled, // Allow Action Items in Prompt Mode
        advancedSettings: config.advancedSettings,
      },
      initialSteps,
    );

    console.log("[HeroSection] processVideo result:", result);
    console.log("[HeroSection] result?.success:", result?.success);

    if (result?.success) {
      console.log("[HeroSection] Sending PROCESS_COMPLETE with MCP data:", {
        mcpPromptsCount: result.mcpPrompts?.length,
        hasMcpPrompt: !!result.mcpPrompt,
        hasManualPrompts: !!result.manualPrompts?.length,
        craftMcpUrl: result.craftMcpUrl,
      });
      send({
        type: "PROCESS_COMPLETE",
        result: {
          success: true,
          copyPrompts: result.copyPrompts,
          mcpPrompts: result.mcpPrompts, // NEW: Array of focused MCP prompts
          mcpPrompt: result.mcpPrompt,
          manualPrompts: result.manualPrompts,
          craftMcpUrl: result.craftMcpUrl,
          usageReport: usageReport || undefined,
        },
      });
      playSuccess(); // Play success sound
      toast.success("Added to Craft!", {
        action: {
          label: "Open Craft",
          onClick: () => {
            window.location.href = "craftdocs://";
          },
        },
      });
    } else {
      console.log("[HeroSection] Sending PROCESS_ERROR");
      send({
        type: "PROCESS_ERROR",
        error: processError || "Processing failed",
      });
      playError(); // Play error sound
    }
  }, [
    state.context,
    send,
    processVideo,
    usageReport,
    processError,
    playSuccess,
    playError,
    playProcessStart,
  ]);

  // Handle process button click - checks for Craft config first
  const handleProcess = useCallback(() => {
    const { config, videoPreview } = state.context;

    // Craft connection is required - show toast if missing
    if (!config.craftConnectionUrl) {
      toast.warning("Craft connection is required", {
        action: {
          label: "Configure ->",
          onClick: () => send({ type: "OPEN_CONFIG" }),
        },
      });
      return;
    }

    // Document selection is required
    if (!config.craftSelectedDocumentId) {
      toast.warning("Please select a document to save to");
      return;
    }

    // Check if AI features are not configured (optional)
    const metadataOnly = videoPreview?.transcriptSupported === false;
    const hasAiConfigured = !!config.aiApiKey && !!config.aiProvider;

    // Show confirmation if AI is not configured and transcript is available
    if (!metadataOnly && !hasAiConfigured) {
      setShowNoApiKeyDialog(true);
      return;
    }

    // Check if output language matches detected language (warn user they're not translating)
    // Only show warning if multi-language is enabled (user expects translation)
    const shouldWarnSameLanguage = 
      config.multiLanguageEnabled &&
      videoPreview?.originalLanguage &&
      config.outputLanguage === videoPreview.originalLanguage;
    
    console.log("[HeroSection] handleProcess - language check:", {
      originalLanguage: videoPreview?.originalLanguage,
      outputLanguage: config.outputLanguage,
      multiLanguageEnabled: config.multiLanguageEnabled,
      shouldWarnSameLanguage,
    });
    
    if (shouldWarnSameLanguage) {
      console.log("[HeroSection] Same language detected with multi-language ON - showing confirmation dialog");
      setShowSameLanguageDialog(true);
      return;
    }

    // Proceed with processing
    executeProcess();
  }, [state.context, send, executeProcess]);

  // Sync processing steps to XState - debounced to reduce re-renders
  const lastProgressKeyRef = useRef<string>("");
  useEffect(() => {
    const progressKey = processingSteps.map(s => `${s.id}:${s.status}`).join(",");
    if (progressKey !== lastProgressKeyRef.current && processingSteps.length > 0) {
      lastProgressKeyRef.current = progressKey;
      send({ type: "PROCESS_PROGRESS", steps: processingSteps });
    }
  }, [processingSteps, send]);

  // Sync streaming data to XState - debounced to reduce re-renders (streaming updates per character)
  useEffect(() => {
    if (!streamingTldr && !sectionFocus) return;
    
    const timeout = setTimeout(() => {
      send({
        type: "PROCESS_STREAMING",
        tldr: streamingTldr,
        sectionFocus: sectionFocus || undefined,
      });
    }, 100); // Debounce 100ms
    
    return () => clearTimeout(timeout);
  }, [streamingTldr, sectionFocus, send]);

  // Handle config changes
  const handleConfigChange = useCallback(
    (config: Partial<WorkflowConfig>) => {
      send({ type: "UPDATE_CONFIG", config });
    },
    [send],
  );

  // Handle create another
  const handleCreateAnother = useCallback(() => {
    resetStream();
    send({ type: "CREATE_ANOTHER" });
    // Focus the input
    setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
  }, [send, resetStream]);

  // Handle retry
  const handleRetry = useCallback(() => {
    resetStream();
    send({ type: "RETRY" });
    handleProcess();
  }, [send, resetStream, handleProcess]);

  const {
    youtubeUrl,
    videoPreview,
    isValidatingUrl,
    config,
    isConfigDialogOpen,
    error,
  } = state.context;

  // Determine if URL is invalid (has error and not validating)
  const isUrlInvalid =
    !!error && !isValidatingUrl && !videoPreview && youtubeUrl.length > 0;

  const currentState = state.value;
  const isIdle = currentState === "idle" || currentState === "validating";
  const isReady = currentState === "ready";
  const isProcessingState = currentState === "processing";
  const isComplete = currentState === "complete";
  const isError = currentState === "error";

  // Map XState state to AnimatedLogo workflow state
  const logoWorkflowState: LogoWorkflowState = isValidatingUrl
    ? "validating"
    : isError
      ? "error"
      : isComplete
        ? "complete"
        : isProcessingState
          ? "processing"
          : isReady
            ? "ready"
            : "idle";

  const showVideoConfig = isReady && !!videoPreview;
  const showProcessing = (isProcessingState || isProcessing) && !isComplete;
  const showResults = isComplete;
  // Hide hero input during processing and results - processing card should be at top
  const showHeroInput = (isIdle || isReady) && !showProcessing && !showResults;

  // Derive single active step for workflow card (exclusive - only one can be active)
  // Priority: results > processing > config > skeleton > null
  type WorkflowStep = "skeleton" | "config" | "processing" | "results" | null;
  const activeStep: WorkflowStep = showResults
    ? "results"
    : showProcessing
      ? "processing"
      : showVideoConfig
        ? "config"
        : isValidatingUrl
          ? "skeleton"
          : null;

  // Track activeStep changes for guarded layout animation logging
  const isNewActiveStep = activeStep !== lastActiveStepRef.current;
  if (isNewActiveStep) {
    console.log("[HeroSection] activeStep CHANGED:", {
      from: lastActiveStepRef.current,
      to: activeStep,
      currentState,
    });
    lastActiveStepRef.current = activeStep;
  }

  // Preload next step's component chunk when user is on config step
  // This eliminates the "stuck" moment from dynamic import latency
  useEffect(() => {
    if (activeStep === "config") {
      // Preload ProcessingStep chunk before user clicks "Craft"
      import("./steps/ProcessingStep");
    } else if (activeStep === "processing") {
      // Preload ResultsStep chunk while processing
      import("./steps/ResultsStep");
    }
  }, [activeStep]);



  return (
    <>
      {/* Hero Section - transparent, background handled by parent */}
      <div className="relative w-full">
        {/* Content - NO layout prop to avoid conflicts with inner layoutId animations */}
        <div className="flex flex-col items-center max-w-7xl px-4 w-full mx-auto text-center py-16 md:py-24 space-y-8 md:space-y-12">
          {/* Logo + Title */}
          <AnimatePresence mode="wait">
            {showHeroInput && (
              <motion.div
                key="hero-header"
                className="flex flex-col md:flex-row items-center gap-1 md:gap-6"
                exit={{ opacity: 0, y: -20, transition: { duration: 0.2 } }}
                onAnimationComplete={(definition) => {
                  if (definition === "exit") {
                    console.log("[HeroSection] hero-header EXIT complete");
                  }
                }}
              >
                {!hideLogoForIntro && (
                  <AnimatedLogo
                    layoutId={skipLayoutAnimations ? undefined : "craftie-logo"}
                    showWelcome={showWelcome}
                    className="scale-75 md:scale-100"
                    workflowState={logoWorkflowState}
                    onLayoutAnimationStart={() =>
                      console.log(
                        "[HeroSection] Logo layout animation START, hideLogoForIntro:",
                        hideLogoForIntro,
                      )
                    }
                    onLayoutAnimationComplete={() =>
                      console.log(
                        "[HeroSection] Logo layout animation COMPLETE",
                      )
                    }
                  />
                )}
                {!hideLogoForIntro && (
                  <motion.h1
                    layoutId={skipLayoutAnimations ? undefined : "craftie-title"}
                    className="text-5xl md:text-7xl lg:text-[82.946px] lg:-ml-5 md:-ml-5 -mt-8 sm:-mt-9 md:mt-0 font-bold text-white tracking-tight"
                    style={{
                      textShadow:
                        "0px 7.74px 15.48px rgba(0,0,0,0.2), 0px 3.096px 6.192px rgba(0,0,0,0.16)",
                    }}
                    transition={{
                      layout: {
                        type: "spring",
                        stiffness: 100,
                        damping: 20,
                        duration: 0.8,
                      },
                    }}
                    onLayoutAnimationStart={() =>
                      console.log(
                        "[HeroSection] Title layout animation START, hideLogoForIntro:",
                        hideLogoForIntro,
                      )
                    }
                    onLayoutAnimationComplete={() =>
                      console.log(
                        "[HeroSection] Title layout animation COMPLETE",
                      )
                    }
                  >
                    Craftie
                  </motion.h1>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Tagline - AnimatePresence for smooth exit during step transitions */}
          <AnimatePresence>
            {showHeroInput && (
              <motion.div
                key="tagline"
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10, transition: { duration: 0.15 } }}
                transition={{
                  duration: 0.4,
                  delay: 0.1,
                  layout: { type: "spring", bounce: 0.15, duration: 0.6 },
                }}
                onAnimationComplete={(definition) => {
                  if (definition === "exit") {
                    console.log("[HeroSection] tagline EXIT complete");
                  }
                }}
              >
                <HeroTagline hideIconsForIntro={hideLogoForIntro} />
              </motion.div>
            )}
          </AnimatePresence>

          {/* YouTube Input + Config Button - AnimatePresence for smooth exit during step transitions */}
          <AnimatePresence>
            {showHeroInput && (
              <motion.div
                key="input-section"
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10, transition: { duration: 0.15 } }}
                transition={{
                  duration: 0.4,
                  delay: 0.2,
                  layout: { type: "spring", bounce: 0.15, duration: 0.6 },
                }}
                onAnimationComplete={(definition) => {
                  if (definition === "exit") {
                    console.log("[HeroSection] input-section EXIT complete");
                  }
                }}
                className="flex items-center gap-3 w-full max-w-[780px]"
              >
                <YouTubeInputHero
                  ref={inputRef}
                  value={youtubeUrl}
                  onChange={handleUrlChange}
                  onValidate={handleValidateUrl}
                  disabled={isProcessingState}
                  className="flex-1"
                  hideIconsForIntro={hideLogoForIntro}
                  isInvalid={isUrlInvalid}
                  isValidating={isValidatingUrl}
                  isValidated={!!videoPreview}
                  errorMessage={error || undefined}
                  detectedType={
                    videoPreview?.isShort === true ? "short" :
                    videoPreview?.isShort === false ? "video" :
                    null
                  }
                />
                <ConfigButton
                  onClick={() => send({ type: "OPEN_CONFIG" })}
                  isConfigured={isConfigValid(config)}
                  config={config}
                  hasValidUrl={!!videoPreview || (!!youtubeUrl && /youtube|youtu\.be/i.test(youtubeUrl))}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Workflow Steps - Simple crossfade transitions (no layoutId - incompatible layouts) */}
          <AnimatePresence mode="wait">
              {/* Loading Skeleton */}
              {activeStep === "skeleton" && (
                <motion.div
                  key="skeleton"
                  initial={{ opacity: 0, y: 16, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  className="w-full max-w-2xl"
                  aria-busy="true"
                  aria-label="Loading video preview"
                >
                  <div
                    className="rounded-3xl bg-white/5 backdrop-blur-sm border border-white/10 p-6 space-y-6"
                    style={{ borderRadius: 24 }}
                  >
                    {/* Video Preview Skeleton */}
                    <div className="flex gap-4">
                      <Skeleton className="w-40 h-24 rounded-xl bg-white/15 flex-shrink-0" />
                      <div className="flex flex-col justify-center min-w-0 text-left">
                        <Skeleton className="h-5 w-48 bg-white/15" />
                        <Skeleton className="h-4 w-32 bg-white/15 mt-1" />
                        <Skeleton className="h-3 w-24 bg-white/15 mt-1" />
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Video Config Step */}
              {activeStep === "config" && (
                <motion.div
                  key="config"
                  initial={{ opacity: 0, y: 24, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  className="w-full max-w-2xl"
                >
                  <VideoConfigStep
                    preview={videoPreview!}
                    config={config}
                    onConfigChange={handleConfigChange}
                    onProcess={handleProcess}
                    onOpenSettings={() => send({ type: "OPEN_CONFIG" })}
                    isProcessing={isProcessingState}
                  />
                </motion.div>
              )}

              {/* Processing Step */}
              {activeStep === "processing" && (
                <motion.div
                  key="processing"
                  initial={{ opacity: 0, y: 24, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  className="w-full max-w-2xl"
                >
                  <ProcessingStep
                    steps={processingSteps}
                    streamingTldr={streamingTldr}
                    sectionFocus={sectionFocus}
                    translationFocus={translationFocus}
                    streamingAiSummary={streamingAiSummary}
                    craftProgress={craftProgress}
                    tierProgress={tierProgress}
                    aiProvider={config.aiMode === "byok" ? config.aiProvider : null}
                    aiModel={config.aiMode === "byok" ? config.selectedModel : undefined}
                  />
                </motion.div>
              )}

              {/* Results Step */}
              {activeStep === "results" && (
                <motion.div
                  key="results"
                  initial={{ opacity: 0, y: 24, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  className="w-full max-w-2xl"
                >
                  <ResultsStep
                    result={state.context.result}
                    usageReport={usageReport}
                    onCreateAnother={handleCreateAnother}
                    onOpenCraft={() => {
                      const appUrl = "craftdocs://";
                      const webUrl = "https://www.craft.do";
                      
                      // Try to open the app
                      window.location.href = appUrl;
                      
                      // Fallback to web after timeout if app doesn't open
                      setTimeout(() => {
                        window.open(webUrl, "_blank");
                      }, 2500);
                    }}
                  />
                </motion.div>
              )}
          </AnimatePresence>

          {/* Error Display */}
          <AnimatePresence mode="wait">
            {isError && error && (
              <motion.div
                key="error"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.4 }}
                className="w-full max-w-2xl p-6 rounded-2xl bg-destructive/10 border border-destructive/20"
              >
                <p className="text-destructive font-medium mb-4">{error}</p>
                <div className="flex gap-3 justify-center">
                  <button
                    onClick={handleRetry}
                    className="px-4 py-2 rounded-full bg-primary text-primary-foreground font-medium hover:opacity-90 transition-opacity"
                  >
                    Retry
                  </button>
                  <button
                    onClick={() => send({ type: "OPEN_CONFIG" })}
                    className="px-4 py-2 rounded-full bg-white/10 text-white font-medium hover:bg-white/20 transition-colors"
                  >
                    Adjust Settings
                  </button>
                  <button
                    onClick={handleCreateAnother}
                    className="px-4 py-2 rounded-full bg-white/10 text-white font-medium hover:bg-white/20 transition-colors"
                  >
                    New Video
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Config Dialog */}
      <ConfigDialog
        open={isConfigDialogOpen}
        onOpenChange={(open) =>
          send({ type: open ? "OPEN_CONFIG" : "CLOSE_CONFIG" })
        }
        config={config}
        onConfigChange={handleConfigChange}
      />

      {/* AI Not Configured - Confirmation Dialog */}
      <AlertDialog
        open={showNoApiKeyDialog}
        onOpenChange={setShowNoApiKeyDialog}
      >
        <AlertDialogContent
          size="sm"
          className="bg-background/80 backdrop-blur-xl border-white/10 shadow-2xl"
        >
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-gradient-to-br from-primary/20 to-primary/5 text-primary">
              <HugeiconsIcon icon={AiCloud01Icon} strokeWidth={2} />
            </AlertDialogMedia>
            <AlertDialogTitle>Skip AI Summary?</AlertDialogTitle>
            <AlertDialogDescription>
              You&apos;ll get a basic Craft note with:
            </AlertDialogDescription>
          </AlertDialogHeader>

          <ul className="text-sm text-muted-foreground space-y-1.5 -mt-2">
            <li className="flex items-center gap-2">
              <span className="text-emerald-500">✓</span> Video title &amp;
              thumbnail
            </li>
            <li className="flex items-center gap-2">
              <span className="text-emerald-500">✓</span> Full transcript
            </li>
            <li className="flex items-center gap-2">
              <span className="text-emerald-500">✓</span> Timestamps &amp;
              metadata
            </li>
          </ul>

          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setShowNoApiKeyDialog(false);
                send({ type: "OPEN_CONFIG" });
              }}
            >
              Set Up AI
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowNoApiKeyDialog(false);
                executeProcess();
              }}
            >
              Skip for Now
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Same Language Confirmation Dialog */}
      <AlertDialog
        open={showSameLanguageDialog}
        onOpenChange={setShowSameLanguageDialog}
      >
        <AlertDialogContent
          size="sm"
          className="bg-background/80 backdrop-blur-xl border-white/10 shadow-2xl"
        >
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-gradient-to-br from-primary/20 to-primary/5 text-primary">
              <HugeiconsIcon icon={GlobeIcon} strokeWidth={2} />
            </AlertDialogMedia>
            <AlertDialogTitle>Same Language Selected</AlertDialogTitle>
            <AlertDialogDescription>
              Multi-language is enabled, but your output language ({getLanguageByCode(config.outputLanguage)?.name || config.outputLanguage}) is the same as the video&apos;s detected language.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <p className="text-sm text-muted-foreground -mt-2">
            Did you mean to translate to a different language?
          </p>

          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setShowSameLanguageDialog(false);
              }}
            >
              Change Language
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowSameLanguageDialog(false);
                executeProcess();
              }}
            >
              Continue Anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export default HeroSection;
