"use client";

import { forwardRef } from "react";
import { motion } from "motion/react";
import { ProcessingSteps } from "@/components/ProcessingSteps";
import { CraftieHeader } from "@/components/CraftieHeader";
import type { PartialVideoSummary } from "@/lib/ai/schema";
import type { ProcessStep } from "@/lib/process-steps";
import type { AIProvider } from "@/lib/ai/provider";

interface SectionFocus {
  current: string | null;
  progress: string;
}

interface TranslationFocus {
  chunk: string | null;
  progress: string;
}

interface CraftProgress {
  current: number;
  total: number;
  section: string;
}

interface TierProgress {
  stage: "chunk-summaries" | "synthesis" | "topic-extraction" | "section-summaries";
  progress: number;
}

interface ProcessingStepProps {
  steps: ProcessStep[];
  streamingTldr?: string;
  sectionFocus?: SectionFocus | null;
  translationFocus?: TranslationFocus | null;
  streamingAiSummary?: PartialVideoSummary | null;
  craftProgress?: CraftProgress | null;
  tierProgress?: TierProgress | null;
  aiProvider?: AIProvider | null;
  aiModel?: string;
}

export const ProcessingStep = forwardRef<HTMLDivElement, ProcessingStepProps>(function ProcessingStep({
  steps,
  streamingTldr,
  sectionFocus,
  translationFocus,
  streamingAiSummary,
  craftProgress,
  tierProgress,
  aiProvider,
  aiModel,
}, ref) {
  return (
    <motion.div
      ref={ref}
      className="space-y-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
    >
      {/* Craftie Header */}
      <CraftieHeader size="lg" />

      {/* Processing Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 400, damping: 30, delay: 0.05 }}
        className="bg-[#1a1a2e]/70 backdrop-blur-3xl border border-white/20 p-6 shadow-2xl"
        style={{ borderRadius: 24 }}
      >
        <ProcessingSteps
          steps={steps}
          title="Processing Video..."
          streamingTldr={streamingTldr}
          sectionFocus={sectionFocus}
          translationFocus={translationFocus}
          streamingAiSummary={streamingAiSummary}
          craftProgress={craftProgress}
          tierProgress={tierProgress}
          aiProvider={aiProvider}
          aiModel={aiModel}
        />
      </motion.div>
    </motion.div>
  );
});

export default ProcessingStep;
