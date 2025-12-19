"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import { 
  FileEditIcon,
  FlashIcon,
  Settings01Icon,
} from "@hugeicons-pro/core-solid-rounded";
import { OpenAI, Claude, Gemini } from "@lobehub/icons";
import type { AIMode } from "@/lib/ai-keys-storage";

interface ModeSelectorProps {
  mode: AIMode;
  onModeChange: (mode: AIMode) => void;
  hasApiKey: boolean;
  onOpenSettings?: () => void;
  className?: string;
}

const modes = [
  {
    id: "existing" as AIMode,
    label: "Prompt Mode",
    icon: FileEditIcon,
    description: "Copy prompts to your AI chat",
  },
  {
    id: "byok" as AIMode,
    label: "Auto Mode",
    icon: FlashIcon,
    description: "Process with your API key",
  },
] as const;

export function ModeSelector({
  mode,
  onModeChange,
  hasApiKey,
  onOpenSettings,
  className,
}: ModeSelectorProps) {
  const [showTutorial, setShowTutorial] = useState(false);

  const handleModeClick = (modeId: AIMode) => {
    // If clicking Auto Mode without API key, show tutorial instead
    if (modeId === "byok" && !hasApiKey) {
      setShowTutorial(true);
      return;
    }
    setShowTutorial(false);
    onModeChange(modeId);
  };

  return (
    <div className={cn("space-y-2", className)}>
      {/* Segmented Control */}
      <div className="relative flex p-1 rounded-xl bg-white/5 border border-white/10">
        {/* Sliding indicator */}
        <motion.div
          layoutId="mode-indicator"
          className="absolute inset-y-1 rounded-lg bg-white/10 border border-white/10"
          style={{
            width: "calc(50% - 4px)",
            left: mode === "existing" ? 4 : "calc(50% + 0px)",
          }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
        />

        {modes.map((m) => {
          const isActive = mode === m.id;
          const needsSetup = m.id === "byok" && !hasApiKey;
          const isDisabled = m.id === "byok" && !hasApiKey;

          return (
            <motion.button
              key={m.id}
              onClick={() => handleModeClick(m.id)}
              whileTap={isDisabled ? undefined : { scale: 0.98 }}
              className={cn(
                "relative z-10 flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors",
                isActive ? "text-white" : "text-white/50 hover:text-white/70",
                isDisabled && !isActive && "opacity-60 cursor-not-allowed"
              )}
            >
              <HugeiconsIcon
                icon={m.icon}
                className={cn(
                  "size-4 transition-colors",
                  isActive 
                    ? m.id === "byok" ? "text-amber-400" : "text-primary" 
                    : "text-white/40"
                )}
              />
              <span>{m.label}</span>
              {needsSetup && (
                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-medium">
                  Setup
                </span>
              )}
            </motion.button>
          );
        })}
      </div>

      {/* Tutorial for Auto Mode setup */}
      <AnimatePresence>
        {showTutorial && !hasApiKey && (
          <motion.div
            initial={{ opacity: 0, y: -8, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto" }}
            exit={{ opacity: 0, y: -8, height: 0 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            className="overflow-hidden"
          >
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-4 space-y-3">
              <p className="text-sm font-medium text-amber-200">
                Set up Auto Mode
              </p>
              <ol className="text-xs text-amber-300/80 space-y-1.5 list-decimal list-inside">
                <li>Open Settings (gear icon)</li>
                <li>Expand &quot;AI Features&quot; section</li>
                <li>Paste your OpenAI, Google, or Anthropic API key</li>
              </ol>
              <div className="flex gap-2">
                {onOpenSettings && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setShowTutorial(false);
                      onOpenSettings();
                    }}
                    className="h-8 text-xs"
                  >
                    <HugeiconsIcon icon={Settings01Icon} className="size-3.5 mr-1.5" />
                    Open Settings
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowTutorial(false)}
                  className="h-8 text-xs text-amber-300 hover:text-amber-200 hover:bg-amber-500/10"
                >
                  Dismiss
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Description with provider icons for Auto Mode */}
      <AnimatePresence>
        {!showTutorial && (
          <motion.div
            initial={false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex items-center justify-between px-1"
          >
            <p className="text-xs text-white/40">
              {mode === "existing" 
                ? "We'll generate prompts you can paste into ChatGPT, Claude, or Gemini"
                : hasApiKey 
                  ? "Process directly using your configured API key"
                  : "Configure your API key in settings to enable"
              }
            </p>
            {mode === "byok" && hasApiKey && (
              <motion.div 
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex items-center gap-1.5"
              >
                <OpenAI size={12} className="opacity-50" />
                <Claude.Color size={12} className="opacity-50" />
                <Gemini.Color size={12} className="opacity-50" />
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default ModeSelector;
