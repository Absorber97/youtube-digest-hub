"use client";

import { useCallback, useEffect, forwardRef } from "react";
import Image from "next/image";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxTrigger,
  ComboboxValue,
  ComboboxEmpty,
} from "@/components/ui/combobox";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  ArrowDown01Icon,
  GlobeIcon,
} from "@hugeicons-pro/core-solid-rounded";
import { OpenAI, Gemini, Claude } from "@lobehub/icons";
import { toast } from "sonner";
import { OUTPUT_LANGUAGES, getLanguageByCode } from "@/lib/languages";
import { MODEL_CATALOG, getModelInfo } from "@/lib/ai/models";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";
import { getApiKey, saveAiMode, type AIProvider, type AIMode } from "@/lib/ai-keys-storage";
import { getDefaultModelForProviderFromDefaults, loadAiDefaults } from "@/lib/ai/defaults-storage";
import { CraftDocumentSelect } from "../CraftDocumentSelect";
import { ModeSelector } from "../ModeSelector";
import type {
  VideoPreview,
  WorkflowConfig,
  CraftDocument,
} from "@/lib/machines/workflowMachine";

interface VideoConfigStepProps {
  preview: VideoPreview;
  config: WorkflowConfig;
  onConfigChange: (config: Partial<WorkflowConfig>) => void;
  onProcess: () => void;
  onOpenSettings: () => void;
  isProcessing: boolean;
}

// Unified model value format: "provider:modelId"
function encodeModelValue(provider: AIProvider, modelId: string): string {
  return `${provider}:${modelId}`;
}

function decodeModelValue(value: string): { provider: AIProvider; modelId: string } | null {
  const [provider, modelId] = value.split(":");
  if (!provider || !modelId) return null;
  return { provider: provider as AIProvider, modelId };
}

// Parse duration string (e.g., "12:34" or "1:23:45") to minutes
function parseDurationToMinutes(duration?: string | null): number {
  if (!duration) return 0;
  const parts = duration.split(":").map(Number);
  if (parts.length === 2) {
    // MM:SS
    return parts[0] + parts[1] / 60;
  } else if (parts.length === 3) {
    // HH:MM:SS
    return parts[0] * 60 + parts[1] + parts[2] / 60;
  }
  return 0;
}

export const VideoConfigStep = forwardRef<HTMLDivElement, VideoConfigStepProps>(function VideoConfigStep({
  preview,
  config,
  onConfigChange,
  onProcess,
  onOpenSettings,
  isProcessing,
}, ref) {
  const { playHover } = useSoundFeedback();

  const metadataOnly = preview.transcriptSupported === false;

  const detectedLang = preview.originalLanguage
    ? getLanguageByCode(preview.originalLanguage)
    : null;

  const modelInfo =
    config.aiProvider && config.selectedModel
      ? getModelInfo(config.aiProvider, config.selectedModel)
      : null;

  // Check if current selection matches saved default
  const savedDefaults = loadAiDefaults();
  const isCurrentModelDefault = 
    config.aiProvider && 
    config.selectedModel &&
    savedDefaults.defaultProvider === config.aiProvider &&
    savedDefaults.defaultModels[config.aiProvider] === config.selectedModel;

  const configuredGoogleKey = getApiKey("google") || "";
  const configuredOpenAIKey = getApiKey("openai") || "";
  const configuredAnthropicKey = getApiKey("anthropic") || "";
  const configuredProviders: AIProvider[] = [
    configuredGoogleKey ? "google" : null,
    configuredOpenAIKey ? "openai" : null,
    configuredAnthropicKey ? "anthropic" : null,
  ].filter(Boolean) as AIProvider[];

  const hasProviders = configuredProviders.length > 0;
  const singleProvider =
    configuredProviders.length === 1 ? configuredProviders[0] : null;

  const currentModelInfo =
    config.aiProvider && config.selectedModel
      ? getModelInfo(config.aiProvider, config.selectedModel)
      : null;
  const forceAllFeatures = config.advancedSettings?.forceAllFeatures ?? false;
  
  // Parse video duration for feature gating
  const videoDurationMinutes = parseDurationToMinutes(preview.duration);
  const maxDurationForFeatures = currentModelInfo?.capabilities.maxDurationForFullFeatures;
  const isLongVideoForModel = maxDurationForFeatures !== undefined && 
    videoDurationMinutes > maxDurationForFeatures;
  
  // Show toggles based on mode:
  // - Prompt Mode ("existing"): ALWAYS show all toggles (no model restrictions)
  // - Auto Mode ("byok"): Show based on model capabilities AND duration limits
  const isPromptMode = config.aiMode === "existing";
  
  const showActionItemsToggle =
    isPromptMode ||
    forceAllFeatures || 
    ((currentModelInfo?.capabilities.actionItems ?? true) && !isLongVideoForModel);
  const showMultiLanguageToggle =
    isPromptMode ||
    forceAllFeatures || 
    ((currentModelInfo?.capabilities.multiLanguage ?? true) && !isLongVideoForModel);

  // Only show language selector if multi-language toggle is visible AND enabled
  const showLanguageSelector =
    showMultiLanguageToggle &&
    config.multiLanguageEnabled &&
    preview.transcriptSupported !== false;

  const applyModelCapabilityGating = useCallback(
    (provider: AIProvider, modelId: string): Partial<WorkflowConfig> => {
      const nextModelInfo = getModelInfo(provider, modelId);
      const nextIsSummaryOnly = nextModelInfo?.capabilities.summaryOnly ?? false;
      const nextMaxDuration = nextModelInfo?.capabilities.maxDurationForFullFeatures;
      const isLongForNextModel = nextMaxDuration !== undefined && 
        videoDurationMinutes > nextMaxDuration;

      const updates: Partial<WorkflowConfig> = {
        aiProvider: provider,
        aiApiKey: getApiKey(provider) || "",
        selectedModel: modelId,
      };

      // Disable features if model is summary-only
      if (nextIsSummaryOnly && !forceAllFeatures) {
        if (config.actionItemsEnabled) {
          updates.actionItemsEnabled = false;
          toast.info(
            `Action items disabled — ${nextModelInfo?.name || modelId} is optimized for summaries`,
          );
        }
        if (config.multiLanguageEnabled) {
          updates.multiLanguageEnabled = false;
          toast.info(
            `Multi-language disabled — ${nextModelInfo?.name || modelId} is optimized for summaries`,
          );
        }
      }
      // Disable features if video is too long for this model
      else if (isLongForNextModel && !forceAllFeatures) {
        if (config.actionItemsEnabled) {
          updates.actionItemsEnabled = false;
          toast.info(
            `Action items disabled — video is ${Math.round(videoDurationMinutes)}min (${nextModelInfo?.name} works best under ${nextMaxDuration}min)`,
          );
        }
        if (config.multiLanguageEnabled) {
          updates.multiLanguageEnabled = false;
          toast.info(
            `Multi-language disabled — video is ${Math.round(videoDurationMinutes)}min (${nextModelInfo?.name} works best under ${nextMaxDuration}min)`,
          );
        }
      }

      return updates;
    },
    [config.actionItemsEnabled, config.multiLanguageEnabled, forceAllFeatures, videoDurationMinutes],
  );

  const handleUnifiedModelChange = useCallback(
    (value: string) => {
      console.log("[VideoConfigStep] handleUnifiedModelChange called:", value);
      const decoded = decodeModelValue(value);
      if (!decoded) {
        console.warn("[VideoConfigStep] Failed to decode model value:", value);
        return;
      }

      const { provider, modelId } = decoded;
      console.log("[VideoConfigStep] Switching to provider:", provider, "model:", modelId);
      onConfigChange(applyModelCapabilityGating(provider, modelId));
    },
    [applyModelCapabilityGating, onConfigChange],
  );

  // Handle AI mode change
  const handleModeChange = useCallback((mode: AIMode) => {
    console.log("[VideoConfigStep] AI mode changed:", mode);
    saveAiMode(mode);
    onConfigChange({ aiMode: mode });
    
    // If switching to BYOK and no API key, prompt to set up
    if (mode === "byok" && !hasProviders) {
      toast.info("Set up your API key to use My API Key mode", {
        action: {
          label: "Configure",
          onClick: onOpenSettings,
        },
      });
    }
  }, [hasProviders, onConfigChange, onOpenSettings]);

  // Auto-select single provider on mount
  useEffect(() => {
    if (!singleProvider) return;
    if (config.aiProvider) return;

    const key = getApiKey(singleProvider) || "";
    if (!key) return;

    const model =
      config.selectedModel ||
      getDefaultModelForProviderFromDefaults(singleProvider);

    onConfigChange(applyModelCapabilityGating(singleProvider, model));
  }, [
    singleProvider,
    config.aiProvider,
    config.selectedModel,
    applyModelCapabilityGating,
    onConfigChange,
  ]);

  // Current unified value for the dropdown
  const currentUnifiedValue =
    config.aiProvider && config.selectedModel
      ? encodeModelValue(config.aiProvider, config.selectedModel)
      : "";

  return (
    <motion.div
      ref={ref}
      className="bg-white/5 backdrop-blur-sm border border-white/10 p-6 space-y-6"
      style={{ borderRadius: 24 }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
    >
      {/* Video Preview */}
      <motion.div
        className="flex gap-4"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 400, damping: 30 }}
      >
        <div className={cn(
          "relative rounded-xl overflow-hidden flex-shrink-0",
          preview.isShort 
            ? "w-16 h-28" // 9:16 vertical (Shorts)
            : "w-40 h-24" // 16:9 horizontal (regular)
        )}>
          <Image
            src={preview.thumbnail}
            alt={preview.title}
            fill
            className="object-cover"
            unoptimized
          />
          {preview.isShort && (
            <Badge className="absolute top-1.5 left-1.5 bg-red-500/90 text-white text-[10px] px-1.5 py-0.5">
              Short
            </Badge>
          )}
          {preview.duration && (
            <Badge className="absolute bottom-1.5 right-1.5 bg-black/80 text-white text-xs px-1.5 py-0.5 font-mono">
              {preview.duration}
            </Badge>
          )}
        </div>
        <div className="flex flex-col justify-center min-w-0 text-left">
          <p className="font-medium text-white line-clamp-2">{preview.title}</p>
          <p className="text-sm text-white/60 mt-1">{preview.channel}</p>
          {detectedLang && (
            <p className="text-xs text-primary mt-1">
              🌐 Detected: {detectedLang.flag} {detectedLang.name}
            </p>
          )}
        </div>
      </motion.div>

      {/* Transcript Not Supported Warning */}
      {preview.transcriptSupported === false && (
        <motion.div
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: "spring", stiffness: 500, damping: 30, delay: 0.1 }}
        >
          <Alert variant="destructive" className="rounded-xl">
            <HugeiconsIcon icon={AlertCircleIcon} className="h-4 w-4" />
            <AlertTitle>AI Summary Coming Soon</AlertTitle>
            <AlertDescription>
              YouTube auto-captions for{" "}
              {preview.originalLanguageName || "this language"} aren&apos;t
              available yet. You can still save video metadata to Craft.
            </AlertDescription>
          </Alert>
        </motion.div>
      )}

      {/* AI Mode Selector - Segmented control, no wrapper */}
      {!metadataOnly && (
        <ModeSelector
          mode={config.aiMode}
          onModeChange={handleModeChange}
          hasApiKey={hasProviders}
          onOpenSettings={onOpenSettings}
        />
      )}

      {/* Feature Toggles - Available for BOTH modes */}
      {!metadataOnly && (
        <div className="flex items-center gap-6 px-1">
          {/* AI Summary - always show in Prompt Mode, optional in Auto Mode */}
          {config.aiMode === "existing" && (
            <label className="flex items-center gap-2 cursor-pointer">
              <Checkbox
                checked={config.aiSummaryEnabled ?? true}
                onCheckedChange={(checked) => {
                  console.log("[VideoConfigStep] AI Summary toggled:", checked);
                  onConfigChange({ aiSummaryEnabled: checked === true });
                }}
                disabled={isProcessing}
              />
              <span className="text-sm text-white/70">AI Summary</span>
            </label>
          )}
          {showActionItemsToggle && (
            <label className="flex items-center gap-2 cursor-pointer">
              <Checkbox
                checked={config.actionItemsEnabled}
                onCheckedChange={(checked) => {
                  console.log("[VideoConfigStep] Action Items toggled:", checked);
                  onConfigChange({ actionItemsEnabled: checked === true });
                }}
                disabled={isProcessing}
              />
              <span className="text-sm text-white/70">Action Items</span>
            </label>
          )}
          {showMultiLanguageToggle && (
            <label className="flex items-center gap-2 cursor-pointer">
              <Checkbox
                checked={config.multiLanguageEnabled}
                onCheckedChange={(checked) => {
                  console.log("[VideoConfigStep] Multi-language toggled:", checked);
                  onConfigChange({ multiLanguageEnabled: checked === true });
                }}
                disabled={isProcessing}
              />
              <span className="text-sm text-white/70">Multi-language</span>
            </label>
          )}
        </div>
      )}

      {/* AI Model Card - Only show when BYOK mode is selected AND has providers */}
      {config.aiMode === "byok" && !metadataOnly && hasProviders && (
        <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-3">
          {/* Model Picker Row */}
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-white/90">AI Model</span>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    className="gap-2 h-9 px-3 text-white/80 hover:text-white hover:bg-white/10"
                    disabled={isProcessing || metadataOnly}
                  >
                    {modelInfo ? (
                      <>
                        {config.aiProvider === "openai" && <OpenAI size={16} />}
                        {config.aiProvider === "google" && <Gemini.Color size={16} />}
                        {config.aiProvider === "anthropic" && <Claude.Color size={16} />}
                        <span>{modelInfo.name}</span>
                        {isCurrentModelDefault && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 ml-0.5 border-primary/50 text-primary">
                            Default
                          </Badge>
                        )}
                      </>
                    ) : (
                      <span className="text-white/50">Select model</span>
                    )}
                    <HugeiconsIcon
                      icon={ArrowDown01Icon}
                      className="w-4 h-4 text-white/50"
                    />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuRadioGroup
                  value={currentUnifiedValue}
                  onValueChange={handleUnifiedModelChange}
                >
                  {/* OpenAI Models */}
                  {configuredOpenAIKey && (
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="flex items-center gap-2">
                        <OpenAI size={14} />
                        OpenAI
                      </DropdownMenuLabel>
                      {MODEL_CATALOG.openai.map((model) => (
                        <DropdownMenuRadioItem
                          key={model.id}
                          value={encodeModelValue("openai", model.id)}
                          className="flex-col items-start gap-0.5 py-2.5"
                        >
                          <div className="flex items-center gap-2 font-medium">
                            {model.name}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {model.bestFor}
                          </p>
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuGroup>
                  )}

                  {/* Separator between providers */}
                  {configuredOpenAIKey && configuredGoogleKey && (
                    <DropdownMenuSeparator />
                  )}

                  {/* Google Models */}
                  {configuredGoogleKey && (
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="flex items-center gap-2">
                        <Gemini.Color size={14} />
                        Google
                      </DropdownMenuLabel>
                      {MODEL_CATALOG.google.map((model) => (
                        <DropdownMenuRadioItem
                          key={model.id}
                          value={encodeModelValue("google", model.id)}
                          className="flex-col items-start gap-0.5 py-2.5"
                        >
                          <div className="flex items-center gap-2 font-medium">
                            {model.name}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {model.bestFor}
                          </p>
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuGroup>
                  )}

                  {/* Separator between Google and Anthropic */}
                  {configuredGoogleKey && configuredAnthropicKey && (
                    <DropdownMenuSeparator />
                  )}

                  {/* Anthropic Models */}
                  {configuredAnthropicKey && (
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="flex items-center gap-2">
                        <Claude.Color size={14} />
                        Anthropic
                      </DropdownMenuLabel>
                      {MODEL_CATALOG.anthropic.map((model) => (
                        <DropdownMenuRadioItem
                          key={model.id}
                          value={encodeModelValue("anthropic", model.id)}
                          className="flex-col items-start gap-0.5 py-2.5"
                        >
                          <div className="flex items-center gap-2 font-medium">
                            {model.name}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {model.bestFor}
                          </p>
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuGroup>
                  )}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Long video warning - features gated due to model + duration */}
          {isLongVideoForModel && !forceAllFeatures && !metadataOnly && (
            <p className="text-xs text-amber-400 pt-1">
              ⚠️ Video is {Math.round(videoDurationMinutes)}min — Action Items & Translation need{" "}
              {config.aiProvider === "openai" ? "GPT-5.2" : config.aiProvider === "google" ? "Gemini 3 Pro" : "Claude Sonnet 4.5"} for best results
            </p>
          )}

          {/* Metadata-only hint */}
          {metadataOnly && (
            <p className="text-xs text-amber-400 pt-1">
              ⚠️ Transcript unavailable — AI will be skipped
            </p>
          )}
        </div>
      )}

      {/* BYOK mode but no providers - show setup prompt */}
      {config.aiMode === "byok" && !metadataOnly && !hasProviders && (
        <Alert className="bg-amber-500/10 border-amber-500/30 rounded-xl">
          <HugeiconsIcon
            icon={AlertCircleIcon}
            className="w-4 h-4 text-amber-500"
          />
          <AlertTitle className="text-amber-200">API Key Required</AlertTitle>
          <AlertDescription className="text-amber-300/80">
            Add an OpenAI, Google, or Anthropic API key to use My API Key mode.
          </AlertDescription>
          <div className="mt-3">
            <Button
              variant="outline"
              className="rounded-full"
              onClick={onOpenSettings}
              disabled={isProcessing}
            >
              Set up API Key
            </Button>
          </div>
        </Alert>
      )}

      {/* Language Selector */}
      {showLanguageSelector && (
        <div className="space-y-2">
          <label className="text-sm font-medium text-white/80 flex items-center gap-2">
            <HugeiconsIcon icon={GlobeIcon} className="w-4 h-4 text-primary" />
            Translate to
          </label>
          <Combobox
            items={OUTPUT_LANGUAGES}
            value={OUTPUT_LANGUAGES.find(
              (l) => l.code === config.outputLanguage,
            )}
            onValueChange={(item) => {
              if (item) onConfigChange({ outputLanguage: item.code });
            }}
            itemToStringLabel={(item) =>
              item ? `${item.flag} ${item.name}` : ""
            }
            itemToStringValue={(item) =>
              `${item.name} ${item.native} ${item.code}`
            }
            disabled={isProcessing}
          >
            <ComboboxTrigger
              render={
                <Button
                  variant="outline"
                  className="h-11 w-full justify-between rounded-full font-normal bg-white/5 border-white/20 hover:bg-white/10"
                  disabled={isProcessing}
                >
                  <ComboboxValue>
                    {(value) =>
                      value ? (
                        <span className="flex items-center gap-2">
                          <span className="text-lg">{value.flag}</span>
                          <span>{value.name}</span>
                        </span>
                      ) : (
                        <span className="text-white/50">
                          Select language...
                        </span>
                      )
                    }
                  </ComboboxValue>
                </Button>
              }
            />
            <ComboboxContent className="rounded-xl">
              <ComboboxInput
                showTrigger={false}
                placeholder="Search languages..."
                className="rounded-xl"
              />
              <ComboboxEmpty>No language found</ComboboxEmpty>
              <ComboboxList>
                {(lang) => (
                  <ComboboxItem
                    key={lang.code}
                    value={lang}
                    className="rounded-lg py-2"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-lg">{lang.flag}</span>
                      <div>
                        <span className="font-medium">{lang.name}</span>
                        {lang.native !== lang.name && (
                          <span className="text-xs text-muted-foreground ml-2">
                            ({lang.native})
                          </span>
                        )}
                      </div>
                    </div>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </div>
      )}

      {/* Craft Document Selection */}
      <CraftDocumentSelect
        connectionUrl={config.craftConnectionUrl}
        documents={config.craftDocuments}
        selectedDocumentId={config.craftSelectedDocumentId}
        onDocumentsLoaded={(docs: CraftDocument[]) =>
          onConfigChange({ craftDocuments: docs })
        }
        onDocumentSelect={(docId: string) =>
          onConfigChange({ craftSelectedDocumentId: docId })
        }
        onOpenSettings={onOpenSettings}
        disabled={isProcessing}
      />

      {/* Process Button */}
      <motion.div
        whileHover={
          !isProcessing &&
          config.craftConnectionUrl &&
          config.craftSelectedDocumentId
            ? { scale: 1.02 }
            : {}
        }
        whileTap={
          !isProcessing &&
          config.craftConnectionUrl &&
          config.craftSelectedDocumentId
            ? { scale: 0.98 }
            : {}
        }
        onHoverStart={() => {
          if (
            !isProcessing &&
            config.craftConnectionUrl &&
            config.craftSelectedDocumentId
          )
            playHover();
        }}
        transition={{ type: "spring", stiffness: 400, damping: 25 }}
      >
        <Button
          onClick={onProcess}
          disabled={
            isProcessing ||
            !config.craftConnectionUrl ||
            !config.craftSelectedDocumentId
          }
          className="w-full h-14 rounded-full text-base font-semibold shadow-lg shadow-primary/25 transition-shadow duration-200 hover:shadow-xl hover:shadow-primary/30"
          size="lg"
        >
          {isProcessing
            ? "Processing..."
            : preview.transcriptSupported === false
              ? "Save Metadata to Craft"
              : "Create Beautiful Craft Note"}
        </Button>
      </motion.div>

      {/* Missing Craft Connection Warning */}
      {!config.craftConnectionUrl && (
        <p className="text-xs text-amber-400 text-center">
          ⚠️ Configure your Craft connection to continue
        </p>
      )}
    </motion.div>
  );
});

export default VideoConfigStep;
