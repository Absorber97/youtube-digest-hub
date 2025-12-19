"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Field, FieldSet, FieldLegend, FieldLabel, FieldContent, FieldDescription } from "@/components/ui/field";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Settings01Icon,
  PaintBoardIcon,
  AiCloud01Icon,
  Key01Icon,
  LockIcon,
  CheckmarkCircle02Icon,
  LinkSquare01Icon,
  AlertCircleIcon,
  Loading03Icon,
  Cancel01Icon,
} from "@hugeicons-pro/core-solid-rounded";
import { OpenAI, Gemini, Claude } from "@lobehub/icons";
import { toast } from "sonner";
import {
  saveApiKey,
  getApiKey,
  deleteApiKey,
  type AIProvider,
} from "@/lib/ai-keys-storage";
import {
  MODEL_CATALOG,
  getDefaultModelForProvider,
  getModelInfo,
} from "@/lib/ai/models";
import { loadAiDefaults, saveAiDefaults } from "@/lib/ai/defaults-storage";
import { AdvancedSettingsAccordion } from "@/components/AdvancedSettingsAccordion";
import { VisualModeSelector } from "@/components/hero/VisualModeSelector";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";
import { useAdvancedSettings } from "@/hooks/useAdvancedSettings";
import type { WorkflowConfig } from "@/lib/machines/workflowMachine";
import { validateConnectionUrl, type CraftDocument } from "@/lib/craft/documents-api";
import { svgPaths } from "@/lib/logo-paths";

// Paste icon matching YouTubeInputHero
function PasteIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      preserveAspectRatio="none"
      viewBox="0 0 24 24"
    >
      <path d={svgPaths.pasteClipboard} fill="currentColor" />
      <path
        clipRule="evenodd"
        d={svgPaths.pasteClip}
        fill="currentColor"
        fillRule="evenodd"
      />
    </svg>
  );
}

interface ConfigDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: WorkflowConfig;
  onConfigChange: (config: Partial<WorkflowConfig>) => void;
}

const sectionAnimation = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2 },
};

export function ConfigDialog({
  open,
  onOpenChange,
  config,
  onConfigChange,
}: ConfigDialogProps) {
  // Local state for API key inputs (not saved until user clicks Save)
  const [tempOpenAIKey, setTempOpenAIKey] = useState("");
  const [tempGoogleKey, setTempGoogleKey] = useState("");
  const [tempAnthropicKey, setTempAnthropicKey] = useState("");
  const [savedKeys, setSavedKeys] = useState<Record<AIProvider, string>>({
    openai: "",
    google: "",
    anthropic: "",
  });

  // Craft URL validation state
  const [tempCraftUrl, setTempCraftUrl] = useState("");
  const [craftUrlValidation, setCraftUrlValidation] = useState<{
    status: "idle" | "validating" | "valid" | "invalid";
    error?: string;
    documents?: CraftDocument[];
  }>({ status: "idle" });

  // API key validation state
  const [openaiValidation, setOpenaiValidation] = useState<{
    status: "idle" | "validating" | "valid" | "invalid";
    error?: string;
  }>({ status: "idle" });
  const [googleValidation, setGoogleValidation] = useState<{
    status: "idle" | "validating" | "valid" | "invalid";
    error?: string;
  }>({ status: "idle" });
  const [anthropicValidation, setAnthropicValidation] = useState<{
    status: "idle" | "validating" | "valid" | "invalid";
    error?: string;
  }>({ status: "idle" });

  // Confirmation dialog state
  const [confirmClear, setConfirmClear] = useState<{
    type: "craft" | "openai" | "google" | "anthropic" | "all" | null;
  }>({ type: null });

  // Default provider/model state (RadioGroup selection)
  const [defaultProvider, setDefaultProvider] = useState<AIProvider | null>(null);
  const [defaultModels, setDefaultModels] = useState<Partial<Record<AIProvider, string>>>({});

  // Advanced settings (for forceAllFeatures check)
  const { settings: advancedSettings } = useAdvancedSettings();

  // Modal sounds
  const { playModalOpen, playModalClose } = useSoundFeedback();
  const prevOpen = useRef(open);

  // Play modal sounds on open/close
  useEffect(() => {
    if (open && !prevOpen.current) {
      playModalOpen();
    } else if (!open && prevOpen.current) {
      playModalClose();
    }
    prevOpen.current = open;
  }, [open, playModalOpen, playModalClose]);

  // Load saved keys and Craft URL when dialog opens
  useEffect(() => {
    if (!open) return;
    const keys: Record<AIProvider, string> = {
      openai: getApiKey("openai") || "",
      google: getApiKey("google") || "",
      anthropic: getApiKey("anthropic") || "",
    };
    // Intentional setState in effect to load state when dialog opens
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSavedKeys(keys);
    setTempOpenAIKey(keys.openai);
    setTempGoogleKey(keys.google);
    setTempAnthropicKey(keys.anthropic);
    
    // Load Craft URL - set to valid if already configured, idle if empty
    setTempCraftUrl(config.craftConnectionUrl);
    setCraftUrlValidation({ 
      status: config.craftConnectionUrl ? "valid" : "idle",
      documents: config.craftDocuments,
    });
    
    // Set API key validation to valid if already saved
    setOpenaiValidation({ status: keys.openai ? "valid" : "idle" });
    setGoogleValidation({ status: keys.google ? "valid" : "idle" });
    setAnthropicValidation({ status: keys.anthropic ? "valid" : "idle" });
    
    // Load default provider/model state for RadioGroups
    const defaults = loadAiDefaults();
    console.log("[ConfigDialog] Loaded defaults:", defaults);
    setDefaultProvider(defaults.defaultProvider);
    setDefaultModels(defaults.defaultModels);
    
    // Auto-enable AI when keys exist (toggle was removed)
    const hasAnyKey = keys.openai || keys.google || keys.anthropic;
    if (hasAnyKey && !config.aiEnabled) {
      onConfigChange({ aiEnabled: true });
    }
  }, [open, config.craftConnectionUrl, config.craftDocuments, config.aiEnabled, onConfigChange]);

  // Validate and save Craft URL
  const handleValidateCraftUrl = useCallback(async () => {
    const url = tempCraftUrl.trim();
    if (!url) return;

    console.log("[ConfigDialog] Validating Craft URL:", url);
    setCraftUrlValidation({ status: "validating" });

    const result = await validateConnectionUrl(url);
    console.log("[ConfigDialog] Validation result:", result);

    if (result.isValid) {
      setCraftUrlValidation({ status: "valid", documents: result.documents });
      onConfigChange({
        craftConnectionUrl: url,
        craftDocuments: result.documents || [],
        craftSelectedDocumentId: result.documents?.[0]?.id || null,
      });
      toast.success(`Connected! Found ${result.documents?.length || 0} document(s)`);
    } else {
      setCraftUrlValidation({ status: "invalid", error: result.error });
      toast.error(result.error || "Failed to connect");
    }
  }, [tempCraftUrl, onConfigChange]);

  // Validate and save API key
  const handleValidateKey = useCallback(async (provider: AIProvider) => {
    const key = provider === "openai" ? tempOpenAIKey.trim() : provider === "google" ? tempGoogleKey.trim() : tempAnthropicKey.trim();
    if (!key) return;

    const setValidation = provider === "openai" ? setOpenaiValidation : provider === "google" ? setGoogleValidation : setAnthropicValidation;
    const providerName = provider === "openai" ? "OpenAI" : provider === "google" ? "Google" : "Anthropic";

    setValidation({ status: "validating" });

    try {
      const res = await fetch("/api/validate-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, apiKey: key }),
      });
      const data = await res.json();

      if (data.valid) {
        // Save the valid key
        saveApiKey(provider, key);
        setSavedKeys((prev) => ({ ...prev, [provider]: key }));
        setValidation({ status: "valid" });

        // Update config with the new key
        if (provider === config.aiProvider) {
          onConfigChange({ aiApiKey: key });
        }

        // Auto-select this provider if none selected
        if (!config.aiProvider) {
          onConfigChange({
            aiProvider: provider,
            aiApiKey: key,
            selectedModel: getDefaultModelForProvider(provider),
          });
        }

        // Auto-enable AI features when first key is saved
        if (!config.aiEnabled) {
          onConfigChange({ aiEnabled: true });
        }

        toast.success(`${providerName} API key validated and saved`);
      } else {
        setValidation({ status: "invalid", error: data.error || "Invalid API key" });
        toast.error(data.error || `Invalid ${providerName} API key`);
      }
    } catch (error) {
      console.error(`[ConfigDialog] Error validating ${provider} key:`, error);
      setValidation({ status: "invalid", error: "Validation failed" });
      toast.error(`Failed to validate ${providerName} API key`);
    }
  }, [tempOpenAIKey, tempGoogleKey, tempAnthropicKey, config.aiProvider, config.aiEnabled, onConfigChange]);

  const handleProviderChange = (provider: AIProvider) => {
    const apiKey = savedKeys[provider] || "";
    const defaultModel = getDefaultModelForProvider(provider);
    const modelInfo = getModelInfo(provider, defaultModel);

    // Check if switching to a summary-only model
    const isSummaryOnly = modelInfo?.capabilities.summaryOnly ?? false;
    const updates: Partial<WorkflowConfig> = {
      aiProvider: provider,
      aiApiKey: apiKey,
      selectedModel: defaultModel,
    };

    // Auto-disable features for summary-only models (unless forceAllFeatures is on)
    if (isSummaryOnly && !advancedSettings.forceAllFeatures) {
      if (config.actionItemsEnabled) {
        updates.actionItemsEnabled = false;
        toast.info(
          `Action items disabled - ${modelInfo?.name} is optimized for summaries`,
        );
      }
      if (config.multiLanguageEnabled) {
        updates.multiLanguageEnabled = false;
        toast.info(
          `Multi-language disabled - ${modelInfo?.name} is optimized for summaries`,
        );
      }
    }

    onConfigChange(updates);
  };

  // Handle model change within the same provider
  const handleModelChange = (modelId: string) => {
    if (!config.aiProvider) return;

    const modelInfo = getModelInfo(config.aiProvider, modelId);
    const isSummaryOnly = modelInfo?.capabilities.summaryOnly ?? false;
    const updates: Partial<WorkflowConfig> = { selectedModel: modelId };

    // Auto-disable features for summary-only models (unless forceAllFeatures is on)
    if (isSummaryOnly && !advancedSettings.forceAllFeatures) {
      if (config.actionItemsEnabled) {
        updates.actionItemsEnabled = false;
        toast.info(
          `Action items disabled - ${modelInfo?.name} is optimized for summaries`,
        );
      }
      if (config.multiLanguageEnabled) {
        updates.multiLanguageEnabled = false;
        toast.info(
          `Multi-language disabled - ${modelInfo?.name} is optimized for summaries`,
        );
      }
    }

    onConfigChange(updates);
  };

  const handleClearAllKeys = () => {
    deleteApiKey("openai");
    deleteApiKey("google");
    deleteApiKey("anthropic");
    setSavedKeys({ openai: "", google: "", anthropic: "" });
    setTempOpenAIKey("");
    setTempGoogleKey("");
    setTempAnthropicKey("");
    onConfigChange({ aiProvider: undefined, aiApiKey: "", aiEnabled: false });
    toast.success("All API keys cleared");
    setConfirmClear({ type: null });
  };

  // Handle confirmed clear for individual items
  const handleConfirmedClear = () => {
    switch (confirmClear.type) {
      case "craft":
        setTempCraftUrl("");
        setCraftUrlValidation({ status: "idle" });
        onConfigChange({ craftConnectionUrl: "", craftDocuments: [], craftSelectedDocumentId: null });
        toast.success("Craft connection cleared");
        break;
      case "openai":
        deleteApiKey("openai");
        setSavedKeys(prev => ({ ...prev, openai: "" }));
        setTempOpenAIKey("");
        if (config.aiProvider === "openai") {
          onConfigChange({ aiProvider: undefined, aiApiKey: "" });
        }
        toast.success("OpenAI API key cleared");
        break;
      case "google":
        deleteApiKey("google");
        setSavedKeys(prev => ({ ...prev, google: "" }));
        setTempGoogleKey("");
        if (config.aiProvider === "google") {
          onConfigChange({ aiProvider: undefined, aiApiKey: "" });
        }
        toast.success("Google API key cleared");
        break;
      case "anthropic":
        deleteApiKey("anthropic");
        setSavedKeys(prev => ({ ...prev, anthropic: "" }));
        setTempAnthropicKey("");
        if (config.aiProvider === "anthropic") {
          onConfigChange({ aiProvider: undefined, aiApiKey: "" });
        }
        toast.success("Anthropic API key cleared");
        break;
      case "all":
        handleClearAllKeys();
        return;
    }
    setConfirmClear({ type: null });
  };

  // Paste from clipboard helper
  const pasteFromClipboard = async (setter: (value: string) => void) => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setter(text);
      }
    } catch {
      toast.error("Could not access clipboard");
    }
  };

  const configuredCount = Object.values(savedKeys).filter(Boolean).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md md:max-w-lg lg:max-w-xl xl:max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl backdrop-blur-sm">
        {/* Hidden element to capture initial focus */}
        <span tabIndex={0} className="sr-only" aria-hidden="true" />
        <DialogHeader>
          <DialogTitle className="text-xl flex items-center gap-2">
            <HugeiconsIcon
              icon={Settings01Icon}
              className="w-5 h-5 text-primary"
            />
            Configuration
          </DialogTitle>
          <DialogDescription>
            Configure your API keys and processing preferences
          </DialogDescription>
        </DialogHeader>

        <AnimatePresence mode="wait">
          <motion.div
            key="config-content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-6 py-4"
          >
            {/* Craft Connection URL - Required */}
            <motion.div
              {...sectionAnimation}
              className="space-y-3 rounded-xl bg-white/8 backdrop-blur-sm p-4 border border-white/15"
            >
              <Label className="text-sm font-semibold flex items-center gap-2">
                <HugeiconsIcon
                  icon={PaintBoardIcon}
                  className="w-4 h-4 text-primary"
                />
                Craft Connect URL
                <Badge variant="secondary" className="text-xs">
                  Required
                </Badge>
              </Label>
              <div className="relative">
                <Input
                  type="url"
                  placeholder="https://connect.craft.do/links/xxx/api/v1"
                  value={tempCraftUrl}
                  autoFocus={false}
                  onChange={(e) => {
                    setTempCraftUrl(e.target.value);
                    setCraftUrlValidation({ status: "idle" });
                  }}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData("text");
                    if (text) {
                      e.preventDefault();
                      setTempCraftUrl(text);
                      setCraftUrlValidation({ status: "idle" });
                    }
                  }}
                  className="h-10 pr-24"
                />
                {/* Inline action icons */}
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {craftUrlValidation.status === "validating" && (
                    <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin text-muted-foreground" />
                  )}
                  {!tempCraftUrl ? (
                    // Empty state - show paste button
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const text = await navigator.clipboard.readText();
                          if (text) {
                            setTempCraftUrl(text);
                            // Auto-validate after paste button click
                            setCraftUrlValidation({ status: "validating" });
                            const result = await validateConnectionUrl(text.trim());
                            if (result.isValid) {
                              setCraftUrlValidation({ status: "valid", documents: result.documents });
                              onConfigChange({
                                craftConnectionUrl: text.trim(),
                                craftDocuments: result.documents || [],
                                craftSelectedDocumentId: result.documents?.[0]?.id || null,
                              });
                              toast.success(`Connected! Found ${result.documents?.length || 0} document(s)`);
                            } else {
                              setCraftUrlValidation({ status: "invalid", error: result.error });
                              toast.error(result.error || "Failed to connect");
                            }
                          }
                        } catch {
                          toast.error("Could not access clipboard");
                        }
                      }}
                      className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                      title="Paste from clipboard"
                    >
                      <PasteIcon className="size-4 text-muted-foreground" />
                    </button>
                  ) : (
                    // Has value - show check (if idle) + clear
                    <>
                      {craftUrlValidation.status === "idle" && (
                        <button
                          type="button"
                          onClick={handleValidateCraftUrl}
                          className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                          title="Validate connection"
                        >
                          <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4 text-muted-foreground hover:text-foreground" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmClear({ type: "craft" })}
                        className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                        title="Clear"
                      >
                        <HugeiconsIcon icon={Cancel01Icon} className="size-4 text-muted-foreground hover:text-foreground" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              {/* Validation feedback */}
              {craftUrlValidation.status === "invalid" && (
                <p className="text-xs text-destructive flex items-center gap-1">
                  <HugeiconsIcon icon={AlertCircleIcon} className="size-3" />
                  {craftUrlValidation.error}
                </p>
              )}
              {craftUrlValidation.status === "valid" && craftUrlValidation.documents && (
                <p className="text-xs text-green-500 flex items-center gap-1">
                  <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" />
                  Connected - {craftUrlValidation.documents.length} document(s) available
                </p>
              )}
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  Craft → Imagine tab → Documents API → Copy URL
                </p>
                <a
                  href="https://www.craft.do/imagine/guide/api/api"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline shrink-0"
                >
                  <HugeiconsIcon icon={LinkSquare01Icon} className="size-3" />
                  Setup guide
                </a>
              </div>
            </motion.div>

            {/* Visual Experience Mode Selector */}
            <motion.div
              {...sectionAnimation}
              transition={{ duration: 0.2, delay: 0.05 }}
              className="rounded-xl bg-white/8 backdrop-blur-sm p-4 border border-white/15"
            >
              <VisualModeSelector />
            </motion.div>

            <div className="border-t border-white/10 pt-6">
              {/* AI Features Accordion */}
              <motion.div
                {...sectionAnimation}
                transition={{ duration: 0.2, delay: 0.05 }}
                className="rounded-xl bg-white/8 backdrop-blur-sm border border-white/15"
              >
                <Accordion type="single" collapsible defaultValue={configuredCount > 0 ? "ai-setup" : undefined}>
                  <AccordionItem value="ai-setup" className="border-0">
                    <AccordionTrigger className="px-4 hover:no-underline">
                      <div className="flex items-center gap-2">
                        <HugeiconsIcon
                          icon={AiCloud01Icon}
                          className="w-4 h-4 text-primary"
                        />
                        <span className="font-semibold">AI Features</span>
                        {configuredCount > 0 ? (
                          <Badge variant="secondary" className="text-xs ml-1">
                            {configuredCount} key{configuredCount > 1 ? "s" : ""} configured
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-xs ml-1 text-muted-foreground">
                            Optional
                          </Badge>
                        )}
                      </div>
                    </AccordionTrigger>
                    <AccordionContent className="px-4">
                      <div className="space-y-4">
                    {/* API Keys Card */}
                    <div className="rounded-xl bg-white/5 p-4 border border-white/10 space-y-4">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm font-semibold flex items-center gap-2">
                          <HugeiconsIcon
                            icon={Key01Icon}
                            className="w-4 h-4 text-primary"
                          />
                          API Keys
                          {configuredCount > 0 && (
                            <Badge variant="secondary" className="text-xs">
                              {configuredCount} configured
                            </Badge>
                          )}
                        </Label>
                        {configuredCount > 0 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmClear({ type: "all" })}
                            className="text-xs text-muted-foreground hover:text-destructive h-7 px-2"
                          >
                            Clear All
                          </Button>
                        )}
                      </div>

                      {/* OpenAI */}
                      <div className="space-y-2">
                        <Label className="text-sm font-medium flex items-center gap-2">
                          <OpenAI size={16} />
                          OpenAI
                        </Label>
                        <div className="relative">
                          <Input
                            type="password"
                            placeholder="sk-proj-..."
                            value={tempOpenAIKey}
                            onChange={(e) => {
                              setTempOpenAIKey(e.target.value);
                              // Reset validation when value changes
                              if (openaiValidation.status !== "idle") {
                                setOpenaiValidation({ status: "idle" });
                              }
                            }}
                            className="h-9 pr-20"
                          />
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            {openaiValidation.status === "validating" && (
                              <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin text-muted-foreground" />
                            )}
                            {!tempOpenAIKey ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const text = await navigator.clipboard.readText();
                                    if (text) {
                                      setTempOpenAIKey(text);
                                      // Auto-validate after paste button click
                                      setOpenaiValidation({ status: "validating" });
                                      const res = await fetch("/api/validate-key", {
                                        method: "POST",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ provider: "openai", apiKey: text }),
                                      });
                                      const data = await res.json();
                                      if (data.valid) {
                                        saveApiKey("openai", text);
                                        setSavedKeys((prev) => ({ ...prev, openai: text }));
                                        setOpenaiValidation({ status: "valid" });
                                        if (config.aiProvider === "openai") {
                                          onConfigChange({ aiApiKey: text });
                                        }
                                        if (!config.aiProvider) {
                                          onConfigChange({
                                            aiProvider: "openai",
                                            aiApiKey: text,
                                            selectedModel: getDefaultModelForProvider("openai"),
                                          });
                                        }
                                        if (!config.aiEnabled) {
                                          onConfigChange({ aiEnabled: true });
                                        }
                                        toast.success("OpenAI API key validated and saved");
                                      } else {
                                        setOpenaiValidation({ status: "invalid", error: data.error || "Invalid API key" });
                                        toast.error(data.error || "Invalid OpenAI API key");
                                      }
                                    }
                                  } catch {
                                    toast.error("Could not access clipboard");
                                  }
                                }}
                                className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                                title="Paste from clipboard"
                              >
                                <PasteIcon className="size-4 text-muted-foreground" />
                              </button>
                            ) : (
                              <>
                                {/* Show check button if not validated yet */}
                                {openaiValidation.status === "idle" && (
                                  <button
                                    type="button"
                                    onClick={() => handleValidateKey("openai")}
                                    className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                                    title="Validate API key"
                                  >
                                    <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4 text-muted-foreground hover:text-foreground" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setConfirmClear({ type: "openai" })}
                                  className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                                  title="Clear"
                                >
                                  <HugeiconsIcon icon={Cancel01Icon} className="size-4 text-muted-foreground hover:text-foreground" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        {openaiValidation.status === "valid" && (
                          <p className="text-xs text-green-600 flex items-center gap-1">
                            <HugeiconsIcon icon={CheckmarkCircle02Icon} className="w-3 h-3" />
                            Configured
                          </p>
                        )}
                        {openaiValidation.status === "invalid" && (
                          <p className="text-xs text-destructive flex items-center gap-1">
                            <HugeiconsIcon icon={AlertCircleIcon} className="w-3 h-3" />
                            {openaiValidation.error || "Invalid API key"}
                          </p>
                        )}
                      </div>

                      {/* Google */}
                      <div className="space-y-2">
                        <Label className="text-sm font-medium flex items-center gap-2">
                          <Gemini.Color size={16} />
                          Google (Gemini)
                        </Label>
                        <div className="relative">
                          <Input
                            type="password"
                            placeholder="AIza..."
                            value={tempGoogleKey}
                            onChange={(e) => {
                              setTempGoogleKey(e.target.value);
                              // Reset validation when value changes
                              if (googleValidation.status !== "idle") {
                                setGoogleValidation({ status: "idle" });
                              }
                            }}
                            className="h-9 pr-20"
                          />
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            {googleValidation.status === "validating" && (
                              <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin text-muted-foreground" />
                            )}
                            {!tempGoogleKey ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const text = await navigator.clipboard.readText();
                                    if (text) {
                                      setTempGoogleKey(text);
                                      // Auto-validate after paste button click
                                      setGoogleValidation({ status: "validating" });
                                      const res = await fetch("/api/validate-key", {
                                        method: "POST",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ provider: "google", apiKey: text }),
                                      });
                                      const data = await res.json();
                                      if (data.valid) {
                                        saveApiKey("google", text);
                                        setSavedKeys((prev) => ({ ...prev, google: text }));
                                        setGoogleValidation({ status: "valid" });
                                        if (config.aiProvider === "google") {
                                          onConfigChange({ aiApiKey: text });
                                        }
                                        if (!config.aiProvider) {
                                          onConfigChange({
                                            aiProvider: "google",
                                            aiApiKey: text,
                                            selectedModel: getDefaultModelForProvider("google"),
                                          });
                                        }
                                        if (!config.aiEnabled) {
                                          onConfigChange({ aiEnabled: true });
                                        }
                                        toast.success("Google API key validated and saved");
                                      } else {
                                        setGoogleValidation({ status: "invalid", error: data.error || "Invalid API key" });
                                        toast.error(data.error || "Invalid Google API key");
                                      }
                                    }
                                  } catch {
                                    toast.error("Could not access clipboard");
                                  }
                                }}
                                className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                                title="Paste from clipboard"
                              >
                                <PasteIcon className="size-4 text-muted-foreground" />
                              </button>
                            ) : (
                              <>
                                {/* Show check button if not validated yet */}
                                {googleValidation.status === "idle" && (
                                  <button
                                    type="button"
                                    onClick={() => handleValidateKey("google")}
                                    className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                                    title="Validate API key"
                                  >
                                    <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4 text-muted-foreground hover:text-foreground" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setConfirmClear({ type: "google" })}
                                  className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                                  title="Clear"
                                >
                                  <HugeiconsIcon icon={Cancel01Icon} className="size-4 text-muted-foreground hover:text-foreground" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        {googleValidation.status === "valid" && (
                          <p className="text-xs text-green-600 flex items-center gap-1">
                            <HugeiconsIcon icon={CheckmarkCircle02Icon} className="w-3 h-3" />
                            Configured
                          </p>
                        )}
                        {googleValidation.status === "invalid" && (
                          <p className="text-xs text-destructive flex items-center gap-1">
                            <HugeiconsIcon icon={AlertCircleIcon} className="w-3 h-3" />
                            {googleValidation.error || "Invalid API key"}
                          </p>
                        )}
                      </div>

                      {/* Anthropic */}
                      <div className="space-y-2">
                        <Label className="text-sm font-medium flex items-center gap-2">
                          <Claude.Color size={16} />
                          Anthropic (Claude)
                        </Label>
                        <div className="relative">
                          <Input
                            type="password"
                            placeholder="sk-ant-..."
                            value={tempAnthropicKey}
                            onChange={(e) => {
                              setTempAnthropicKey(e.target.value);
                              if (anthropicValidation.status !== "idle") {
                                setAnthropicValidation({ status: "idle" });
                              }
                            }}
                            className="h-9 pr-20"
                          />
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            {anthropicValidation.status === "validating" && (
                              <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin text-muted-foreground" />
                            )}
                            {!tempAnthropicKey ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const text = await navigator.clipboard.readText();
                                    if (text) {
                                      setTempAnthropicKey(text);
                                      setAnthropicValidation({ status: "validating" });
                                      const res = await fetch("/api/validate-key", {
                                        method: "POST",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ provider: "anthropic", apiKey: text }),
                                      });
                                      const data = await res.json();
                                      if (data.valid) {
                                        saveApiKey("anthropic", text);
                                        setSavedKeys((prev) => ({ ...prev, anthropic: text }));
                                        setAnthropicValidation({ status: "valid" });
                                        if (config.aiProvider === "anthropic") {
                                          onConfigChange({ aiApiKey: text });
                                        }
                                        if (!config.aiProvider) {
                                          onConfigChange({
                                            aiProvider: "anthropic",
                                            aiApiKey: text,
                                            selectedModel: getDefaultModelForProvider("anthropic"),
                                          });
                                        }
                                        if (!config.aiEnabled) {
                                          onConfigChange({ aiEnabled: true });
                                        }
                                        toast.success("Anthropic API key validated and saved");
                                      } else {
                                        setAnthropicValidation({ status: "invalid", error: data.error || "Invalid API key" });
                                        toast.error(data.error || "Invalid Anthropic API key");
                                      }
                                    }
                                  } catch {
                                    toast.error("Could not access clipboard");
                                  }
                                }}
                                className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                                title="Paste from clipboard"
                              >
                                <PasteIcon className="size-4 text-muted-foreground" />
                              </button>
                            ) : (
                              <>
                                {anthropicValidation.status === "idle" && (
                                  <button
                                    type="button"
                                    onClick={() => handleValidateKey("anthropic")}
                                    className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                                    title="Validate API key"
                                  >
                                    <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4 text-muted-foreground hover:text-foreground" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setConfirmClear({ type: "anthropic" })}
                                  className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                                  title="Clear"
                                >
                                  <HugeiconsIcon icon={Cancel01Icon} className="size-4 text-muted-foreground hover:text-foreground" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        {anthropicValidation.status === "valid" && (
                          <p className="text-xs text-green-600 flex items-center gap-1">
                            <HugeiconsIcon icon={CheckmarkCircle02Icon} className="w-3 h-3" />
                            Configured
                          </p>
                        )}
                        {anthropicValidation.status === "invalid" && (
                          <p className="text-xs text-destructive flex items-center gap-1">
                            <HugeiconsIcon icon={AlertCircleIcon} className="w-3 h-3" />
                            {anthropicValidation.error || "Invalid API key"}
                          </p>
                        )}
                      </div>

                      {/* Privacy notice */}
                      <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex gap-3">
                        <HugeiconsIcon
                          icon={LockIcon}
                          className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                        />
                        <div>
                          <p className="text-xs font-medium text-emerald-800 dark:text-emerald-200">
                            Your keys stay with you
                          </p>
                          <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-1">
                            Keys are stored locally in your browser and sent
                            directly to OpenAI/Google/Anthropic. Never saved on any
                            server.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Provider & Model Defaults */}
                    <div className="rounded-xl bg-white/5 p-4 border border-white/10 space-y-4">
                      <Label className="text-sm font-semibold flex items-center gap-2">
                        <HugeiconsIcon
                          icon={AiCloud01Icon}
                          className="w-4 h-4 text-primary"
                        />
                        Default Provider & Model
                      </Label>

                      {/* No providers configured */}
                      {!savedKeys.openai && !savedKeys.google && !savedKeys.anthropic && (
                        <p className="text-xs text-muted-foreground">
                          Configure API keys above to set a default provider.
                        </p>
                      )}

                      {/* Provider Selection with RadioGroup */}
                      {(savedKeys.openai || savedKeys.google || savedKeys.anthropic) && (
                        <FieldSet className="gap-3">
                          <FieldLegend variant="label" className="text-xs text-muted-foreground mb-1">
                            Default Provider
                          </FieldLegend>
                          <RadioGroup
                            value={defaultProvider || ""}
                            onValueChange={(value) => {
                              const provider = value as AIProvider;
                              console.log("[ConfigDialog] Default provider changed:", provider);
                              setDefaultProvider(provider);
                              
                              // Get or set default model for this provider
                              const model = defaultModels[provider] || getDefaultModelForProvider(provider);
                              setDefaultModels(prev => ({ ...prev, [provider]: model }));
                              
                              // Save to localStorage
                              const saved = saveAiDefaults({
                                defaultProvider: provider,
                                defaultModels: { [provider]: model },
                              });
                              console.log("[ConfigDialog] Saved defaults:", saved);
                              
                              // Also update current config to match
                              handleProviderChange(provider);
                              toast.success(`${provider === "anthropic" ? "Claude" : provider === "google" ? "Gemini" : "OpenAI"} set as default`);
                            }}
                            className="gap-2"
                          >
                            {savedKeys.openai && (
                              <Field orientation="horizontal">
                                <RadioGroupItem value="openai" id="default-provider-openai" />
                                <FieldLabel htmlFor="default-provider-openai" className="font-normal flex items-center gap-2 cursor-pointer">
                                  <OpenAI size={16} />
                                  <span>OpenAI</span>
                                </FieldLabel>
                              </Field>
                            )}
                            {savedKeys.google && (
                              <Field orientation="horizontal">
                                <RadioGroupItem value="google" id="default-provider-google" />
                                <FieldLabel htmlFor="default-provider-google" className="font-normal flex items-center gap-2 cursor-pointer">
                                  <Gemini.Color size={16} />
                                  <span>Google</span>
                                </FieldLabel>
                              </Field>
                            )}
                            {savedKeys.anthropic && (
                              <Field orientation="horizontal">
                                <RadioGroupItem value="anthropic" id="default-provider-anthropic" />
                                <FieldLabel htmlFor="default-provider-anthropic" className="font-normal flex items-center gap-2 cursor-pointer">
                                  <Claude.Color size={16} />
                                  <span>Claude</span>
                                </FieldLabel>
                              </Field>
                            )}
                          </RadioGroup>
                        </FieldSet>
                      )}

                      {/* Model Selection with RadioGroup */}
                      {defaultProvider && savedKeys[defaultProvider] && (
                        <motion.div
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                        >
                          <FieldSet className="gap-3">
                            <FieldLegend variant="label" className="text-xs text-muted-foreground mb-1">
                              Default Model for {defaultProvider === "anthropic" ? "Claude" : defaultProvider === "google" ? "Gemini" : "OpenAI"}
                            </FieldLegend>
                            <RadioGroup
                              value={defaultModels[defaultProvider] || ""}
                              onValueChange={(value) => {
                                const modelId = value as string;
                                console.log("[ConfigDialog] Default model changed:", modelId);
                                setDefaultModels(prev => ({ ...prev, [defaultProvider]: modelId }));
                                
                                // Save to localStorage
                                saveAiDefaults({
                                  defaultModels: { [defaultProvider]: modelId },
                                });
                                
                                // Also update current config
                                handleModelChange(modelId);
                              }}
                              className="gap-2"
                            >
                              {MODEL_CATALOG[defaultProvider]?.map((model) => (
                                <Field orientation="horizontal" key={model.id}>
                                  <RadioGroupItem value={model.id} id={`default-model-${model.id}`} />
                                  <FieldContent className="cursor-pointer">
                                    <FieldLabel htmlFor={`default-model-${model.id}`} className="font-normal cursor-pointer">
                                      {model.name}
                                    </FieldLabel>
                                    <FieldDescription className="text-[11px]">
                                      {model.bestFor}
                                    </FieldDescription>
                                  </FieldContent>
                                </Field>
                              ))}
                            </RadioGroup>
                          </FieldSet>
                        </motion.div>
                      )}
                    </div>

                      </div>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </motion.div>
            </div>

            {/* Advanced Settings */}
            <motion.div
              {...sectionAnimation}
              transition={{ duration: 0.2, delay: 0.1 }}
              className="border-t border-white/10 pt-6"
            >
              <AdvancedSettingsAccordion className="border-0 shadow-none" />
            </motion.div>
          </motion.div>
        </AnimatePresence>

      </DialogContent>

      {/* Confirmation Dialog for clearing */}
      <Dialog open={confirmClear.type !== null} onOpenChange={(open) => !open && setConfirmClear({ type: null })}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HugeiconsIcon icon={AlertCircleIcon} className="size-5 text-amber-500" />
              Confirm Clear
            </DialogTitle>
            <DialogDescription>
              {confirmClear.type === "craft" && "Are you sure you want to clear the Craft connection URL? You'll need to re-enter it to save summaries to Craft."}
              {confirmClear.type === "openai" && "Are you sure you want to clear the OpenAI API key?"}
              {confirmClear.type === "google" && "Are you sure you want to clear the Google API key?"}
              {confirmClear.type === "anthropic" && "Are you sure you want to clear the Anthropic API key?"}
              {confirmClear.type === "all" && "Are you sure you want to clear all API keys? This will disable AI features."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => setConfirmClear({ type: null })}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleConfirmedClear}>
              Clear
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}

export default ConfigDialog;
