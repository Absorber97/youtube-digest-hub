"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  SparklesIcon,
  RocketIcon,
  ViewIcon,
} from "@hugeicons-pro/core-solid-rounded";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useVisualMode, type VisualMode } from "@/lib/visual-mode";

interface ModeOption {
  value: VisualMode;
  label: string;
  description: string;
  icon: typeof SparklesIcon;
}

const MODE_OPTIONS: ModeOption[] = [
  {
    value: "pro",
    label: "Pro",
    description: "Full visual experience with animations & sounds",
    icon: SparklesIcon,
  },
  {
    value: "basic",
    label: "Basic",
    description: "Fast & focused, no animations or sounds",
    icon: RocketIcon,
  },
];

export function VisualModeSelector() {
  const { mode, setMode, features } = useVisualMode();
  const [pendingMode, setPendingMode] = useState<VisualMode | null>(null);

  const handleModeSwitch = () => {
    if (pendingMode) {
      setMode(pendingMode);
      window.location.reload();
    }
  };

  return (
    <div className="space-y-3">
      <Label className="text-sm font-semibold flex items-center gap-2">
        <HugeiconsIcon
          icon={ViewIcon}
          className="w-4 h-4 text-primary"
        />
        Visual Experience
      </Label>
      
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Visual experience mode">
        {MODE_OPTIONS.map((option) => {
          const isSelected = mode === option.value;
          return (
            <motion.button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => {
                if (option.value !== mode) {
                  setPendingMode(option.value);
                }
              }}
              className={cn(
                "relative flex flex-col items-start gap-2 rounded-xl p-4 text-left transition-colors",
                "border-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                isSelected
                  ? "border-primary bg-primary/10"
                  : "border-white/15 bg-white/5 hover:bg-white/10 hover:border-white/25"
              )}
              whileHover={features.motionAnimations ? { scale: 1.02 } : {}}
              whileTap={features.motionAnimations ? { scale: 0.98 } : {}}
            >
              <div className="flex items-center gap-2">
                <HugeiconsIcon
                  icon={option.icon}
                  className={cn(
                    "w-5 h-5",
                    isSelected ? "text-primary" : "text-white/60"
                  )}
                />
                <span className={cn(
                  "font-semibold",
                  isSelected ? "text-primary" : "text-white"
                )}>
                  {option.label}
                </span>
              </div>
              <p className="text-xs text-white/60 leading-relaxed">
                {option.description}
              </p>
              
              {/* Selection indicator */}
              <div
                className={cn(
                  "absolute top-3 right-3 w-4 h-4 rounded-full border-2 flex items-center justify-center",
                  isSelected
                    ? "border-primary bg-primary"
                    : "border-white/30 bg-transparent"
                )}
              >
                {isSelected && (
                  <div className="w-1.5 h-1.5 rounded-full bg-white" />
                )}
              </div>
            </motion.button>
          );
        })}
      </div>
      
      <p className="text-xs text-muted-foreground">
        Desktop defaults to Pro, mobile to Basic. Respects system reduced-motion preference.
      </p>

      {/* Confirmation Dialog */}
      <AlertDialog open={!!pendingMode} onOpenChange={(open) => !open && setPendingMode(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Switch to {pendingMode === "pro" ? "Pro" : "Basic"} mode?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The page will reload to apply the new visual experience settings.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleModeSwitch}>
              Switch & Reload
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default VisualModeSelector;
