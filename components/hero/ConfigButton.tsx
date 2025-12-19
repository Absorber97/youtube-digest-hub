"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Settings01Icon,
  CheckmarkCircle02Icon,
  Alert02Icon,
} from "@hugeicons-pro/core-solid-rounded";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { WorkflowConfig } from "@/lib/machines/workflowMachine";

interface ConfigButtonProps {
  onClick: () => void;
  isConfigured: boolean;
  config: WorkflowConfig;
  hasValidUrl: boolean;
  className?: string;
}

export function ConfigButton({
  onClick,
  isConfigured,
  config,
  hasValidUrl,
  className,
}: ConfigButtonProps) {
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  // Auto-open tooltip when URL is valid but config is incomplete
  useEffect(() => {
    if (hasValidUrl && !isConfigured && !dismissed) {
      const timer = setTimeout(() => setTooltipOpen(true), 800);
      return () => clearTimeout(timer);
    }
  }, [hasValidUrl, isConfigured, dismissed]);

  // Reset state when configured (separate effect to avoid lint warning)
  useEffect(() => {
    if (isConfigured) {
      // Intentional setState in effect to sync state with external config change
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTooltipOpen(false);

      setDismissed(false);
    }
  }, [isConfigured]);

  // Tooltip content based on what's missing
  const tooltipContent = useMemo(() => {
    if (!config.craftConnectionUrl) {
      return {
        icon: Alert02Icon,
        title: "Craft Connection Required",
        description: "Add your Craft Connect URL to save notes",
        urgent: true,
      };
    }
    if (config.aiEnabled && !config.aiApiKey) {
      return {
        icon: Alert02Icon,
        title: "AI API Key Missing",
        description: "Add an API key to enable AI summaries",
        urgent: true,
      };
    }
    return {
      icon: CheckmarkCircle02Icon,
      title: "Ready to go!",
      description: "All settings configured",
      urgent: false,
    };
  }, [config.craftConnectionUrl, config.aiEnabled, config.aiApiKey]);

  const handleClick = () => {
    setTooltipOpen(false);
    setDismissed(true);
    onClick();
  };

  return (
    <Tooltip open={tooltipOpen} onOpenChange={setTooltipOpen}>
      <TooltipTrigger
        render={
          <motion.button
            onClick={handleClick}
            className={cn(
              "relative p-2 rounded-full transition-colors",
              "bg-white/10 hover:bg-white/20 backdrop-blur-sm",
              "border border-white/20 hover:border-white/40",
              className,
            )}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            aria-label="Configuration settings"
          >
            <HugeiconsIcon
              icon={Settings01Icon}
              className="size-5 text-white"
              strokeWidth={2}
            />

            {/* Indicator dot */}
            <AnimatePresence>
              {!isConfigured && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{
                    scale: [1, 1.2, 1],
                    opacity: [1, 0.8, 1],
                  }}
                  exit={{ scale: 0 }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="absolute -top-1 -right-1 size-3 bg-primary rounded-full"
                />
              )}
            </AnimatePresence>
          </motion.button>
        }
      />

      <TooltipContent
        side="bottom"
        sideOffset={8}
        className={cn(
          "px-4 py-3 max-w-[240px]",
          tooltipContent.urgent && "border-amber-500/30 bg-amber-950/80",
        )}
      >
        <div className="flex items-start gap-3">
          <HugeiconsIcon
            icon={tooltipContent.icon}
            className={cn(
              "size-5 shrink-0 mt-0.5",
              tooltipContent.urgent ? "text-amber-400" : "text-emerald-400",
            )}
          />
          <div>
            <p className="font-medium text-sm">{tooltipContent.title}</p>
            <p className="text-xs text-white/60 mt-0.5">
              {tooltipContent.description}
            </p>
          </div>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

export default ConfigButton;
