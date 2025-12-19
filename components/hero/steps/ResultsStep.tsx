"use client";

import { useEffect } from "react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { CostDisplay } from "@/components/CostDisplay";
import { PromptCopyPanel } from "@/components/PromptCopyPanel";
import { CraftieHeader } from "@/components/CraftieHeader";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowUpRight01Icon,
  PlusSignCircleIcon,
  CheckmarkCircle02Icon,
} from "@hugeicons-pro/core-solid-rounded";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";
import { useCelebration } from "@/lib/hooks/useCelebration";
import type { ProcessingResult } from "@/lib/machines/workflowMachine";
import type { UsageReport } from "@/hooks/useProcessStream";

interface ResultsStepProps {
  result: ProcessingResult | null;
  usageReport?: UsageReport | null;
  onCreateAnother: () => void;
  onOpenCraft: () => void;
}

export function ResultsStep({
  result,
  usageReport,
  onCreateAnother,
  onOpenCraft,
}: ResultsStepProps) {
  const { playClick } = useSoundFeedback();
  const { celebrate } = useCelebration();

  // Fire confetti celebration on mount
  useEffect(() => {
    celebrate();
  }, [celebrate]);

  return (
    <motion.div
      layout
      className="space-y-4"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      onLayoutAnimationStart={() =>
        console.log("[ResultsStep] inner layout START")
      }
      onLayoutAnimationComplete={() =>
        console.log("[ResultsStep] inner layout COMPLETE")
      }
    >
      {/* Craftie Header */}
      <CraftieHeader size="lg" />

      {/* Results Card */}
      <motion.div
        layout
        className="bg-[#1a1a2e]/70 backdrop-blur-3xl border border-white/20 p-6 space-y-6 shadow-2xl"
        style={{ borderRadius: 24 }}
        transition={{ layout: { type: "spring", stiffness: 200, damping: 25 } }}
      >
        {/* Success Header */}
        <div className="text-center">
          <motion.div
            initial={{ scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{
              type: "spring",
              stiffness: 300,
              damping: 12,
              delay: 0.1,
            }}
            className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-500/25 border border-emerald-500/20 mb-4"
          >
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              className="size-8 text-emerald-400"
            />
          </motion.div>
          <motion.h3
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="text-xl font-semibold text-white"
          >
            Added to Craft!
          </motion.h3>
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="text-white/60 mt-1"
          >
            Your video note has been saved to your document
          </motion.p>
        </div>

        {/* Cost Display */}
        {usageReport && <CostDisplay usage={usageReport} />}

        {/* Copy Prompts (AI-free mode) */}
        {(result?.mcpPrompts?.length || result?.mcpPrompt || (result?.copyPrompts && result.copyPrompts.length > 0)) && (
          <PromptCopyPanel 
            mcpPrompts={result.mcpPrompts}
            mcpPrompt={result.mcpPrompt}
            manualPrompts={result.manualPrompts}
            craftMcpUrl={result.craftMcpUrl}
            prompts={result.copyPrompts} // Legacy fallback
          />
        )}

        {/* Action Buttons */}
        <div className="space-y-3">
          <Button
            onClick={() => {
              playClick();
              onOpenCraft();
            }}
            className="w-full h-14 rounded-2xl text-base font-semibold shadow-lg shadow-primary/25 transition-all duration-200 hover:scale-[1.02] hover:shadow-xl hover:shadow-primary/30 active:scale-[0.98]"
            size="lg"
          >
            <HugeiconsIcon icon={ArrowUpRight01Icon} className="mr-2 size-5" />
            Open in Craft
          </Button>

          <Button
            onClick={() => {
              playClick();
              onCreateAnother();
            }}
            variant="outline"
            className="w-full h-12 rounded-full text-base font-medium bg-white/5 border-white/20 hover:bg-white/10 transition-all duration-200 hover:scale-[1.01] active:scale-[0.99]"
            size="lg"
          >
            <HugeiconsIcon icon={PlusSignCircleIcon} className="mr-2 size-5" />
            Create Another Note
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default ResultsStep;
