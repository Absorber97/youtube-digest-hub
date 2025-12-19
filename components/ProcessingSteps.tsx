"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons-pro/core-solid-rounded";
import type { ProcessStep } from "@/lib/process-steps";
import type { PartialVideoSummary } from "@/lib/ai/schema";
import type { AIProvider } from "@/lib/ai/provider";
import { getModelInfo } from "@/lib/ai/models";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";
import { cn } from "@/lib/utils";
import { Claude } from "@lobehub/icons";

// Provider logos as inline SVGs
function GeminiLogo({ className }: { className?: string }) {
  return (
    <svg
      className={cn("size-4", className)}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z"
        fill="url(#gemini-gradient)"
      />
      <defs>
        <linearGradient
          id="gemini-gradient"
          x1="2"
          y1="2"
          x2="22"
          y2="22"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#4285F4" />
          <stop offset="0.5" stopColor="#9B72CB" />
          <stop offset="1" stopColor="#D96570" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function OpenAILogo({ className }: { className?: string }) {
  return (
    <svg
      className={cn("size-4", className)}
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.8956zm16.5963 3.8558L13.1038 8.364l2.0201-1.1638a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.4043-.6813zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
    </svg>
  );
}



// CircularGauge - Ported from Maia Core vercel.tsx
// Added rotation animation for active state to show system is working
function CircularGauge({
  percentage,
  status,
  size = "default",
}: {
  percentage: number;
  status: "pending" | "active" | "done" | "error";
  size?: "default" | "sm";
}) {
  const normalizedPercentage = Math.min(Math.max(percentage, 0), 100);
  const circumference = 2 * Math.PI * 42.5;
  const strokePercent = (normalizedPercentage / 100) * circumference;
  const dimensions = size === "sm" ? 14 : 16;

  // For active state, use a pulsing/rotating effect to show activity
  const isActive = status === "active";

  return (
    <motion.svg
      aria-hidden="true"
      fill="none"
      height={dimensions}
      width={dimensions}
      strokeWidth="2"
      viewBox="0 0 100 100"
      className={cn(
        "transition-colors duration-200",
        status === "done" && "text-lime-500",
        status === "active" && "text-primary",
        status === "pending" && "text-muted-foreground/40",
        status === "error" && "text-red-500",
      )}
      initial={{ scale: 0.8, opacity: 0, rotate: -90 }}
      animate={{
        scale: 1,
        opacity: 1,
        rotate: isActive ? [-90, 270] : -90,
      }}
      transition={{
        scale: { type: "spring", bounce: 0.4, duration: 0.5 },
        opacity: { type: "spring", bounce: 0.4, duration: 0.5 },
        rotate: isActive
          ? { duration: 2, repeat: Infinity, ease: "linear" }
          : { duration: 0 },
      }}
    >
      {/* Background circle */}
      <circle
        cx="50"
        cy="50"
        r="42.5"
        strokeWidth="12"
        strokeDashoffset="0"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="opacity-25"
        stroke="currentColor"
        style={{
          strokeDasharray: `${circumference} ${circumference}`,
        }}
      />
      {/* Progress circle */}
      <motion.circle
        cx="50"
        cy="50"
        r="42.5"
        strokeWidth="12"
        strokeDashoffset="0"
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="currentColor"
        initial={{ strokeDasharray: `0 ${circumference}` }}
        animate={{ strokeDasharray: `${strokePercent} ${circumference}` }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      />
    </motion.svg>
  );
}

// Rolling window focus states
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

// Tier progress for long video AI processing
interface TierProgress {
  stage: "chunk-summaries" | "synthesis" | "topic-extraction" | "section-summaries";
  progress: number;
}

// Human-friendly stage names for tier progress
function getStageName(stage: string): string {
  switch (stage) {
    case "chunk-summaries":
      return "Analyzing segments";
    case "synthesis":
      return "Synthesizing summary";
    case "topic-extraction":
      return "Identifying topics";
    case "section-summaries":
      return "Summarizing sections";
    default:
      return "Processing";
  }
}

interface ProcessingStepsProps {
  steps: ProcessStep[];
  title?: string;
  streamingTldr?: string;
  sectionFocus?: SectionFocus | null;
  translationFocus?: TranslationFocus | null;
  streamingAiSummary?: PartialVideoSummary | null;
  craftProgress?: CraftProgress | null;
  tierProgress?: TierProgress | null;
  aiProvider?: AIProvider | null;
  aiModel?: string;
}

export function ProcessingSteps({
  steps,
  title = "Processing...",
  streamingTldr = "",
  sectionFocus,
  translationFocus,
  streamingAiSummary,
  craftProgress,
  tierProgress,
  aiProvider,
  aiModel,
}: ProcessingStepsProps) {
  // Get model info for display
  const modelInfo =
    aiProvider && aiModel ? getModelInfo(aiProvider, aiModel) : null;
  const { playStepTick } = useSoundFeedback();
  const prevStepStatuses = useRef<Record<string, string>>({});

  useEffect(() => {
    steps.forEach((step) => {
      const prevStatus = prevStepStatuses.current[step.id];
      if (
        prevStatus === "active" &&
        step.status === "done" &&
        !step.isSubstep
      ) {
        playStepTick();
      }
    });
    prevStepStatuses.current = Object.fromEntries(
      steps.map((s) => [s.id, s.status]),
    );
  }, [steps, playStepTick]);

  const summaryStep = steps.find((s) => s.id === "summary");
  const isAiStreaming = summaryStep?.status === "active";

  const [elapsedTimes, setElapsedTimes] = useState<Record<string, number>>({});

  useEffect(() => {
    const activeStepIds = new Set(
      steps.filter((s) => s.status === "active").map((s) => s.id),
    );
    const completedStepIds = new Set(
      steps
        .filter((s) => s.status === "done" || s.status === "error")
        .map((s) => s.id),
    );

    if (activeStepIds.size === 0 && completedStepIds.size === 0) return;

    const interval = setInterval(() => {
      setElapsedTimes((prev) => {
        const next = { ...prev };
        let changed = false;

        activeStepIds.forEach((id) => {
          next[id] = (next[id] || 0) + 0.1;
          changed = true;
        });

        completedStepIds.forEach((id) => {
          if (next[id] !== undefined) {
            delete next[id];
            changed = true;
          }
        });

        return changed ? next : prev;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [steps]);

  // Group steps by parent for tree structure
  const { parentSteps, substepsByParent } = useMemo(() => {
    const parents: ProcessStep[] = [];
    const substeps: Record<string, ProcessStep[]> = {};

    steps.forEach((step) => {
      if (step.isSubstep && step.parentId) {
        if (!substeps[step.parentId]) substeps[step.parentId] = [];
        substeps[step.parentId].push(step);
      } else {
        parents.push(step);
      }
    });

    return { parentSteps: parents, substepsByParent: substeps };
  }, [steps]);

  // Calculate parent step statuses based on children
  const getParentStatus = (parentId: string): ProcessStep["status"] => {
    const children = substepsByParent[parentId] || [];
    if (children.length === 0) return "pending";

    const childStatuses = children.map((c) => c.status);
    if (childStatuses.every((s) => s === "done")) return "done";
    if (childStatuses.some((s) => s === "active")) return "active";
    if (childStatuses.some((s) => s === "error")) return "error";
    return "pending";
  };

  const getParentTime = (parentId: string): number | undefined => {
    const children = substepsByParent[parentId] || [];
    if (children.every((c) => c.status === "done")) {
      return children.reduce((sum, c) => sum + (c.time || 0), 0);
    }
    return undefined;
  };

  // Calculate progress
  const allSubsteps = Object.values(substepsByParent).flat();
  const standaloneSteps = parentSteps.filter((p) => !substepsByParent[p.id]);
  const countableSteps = [...allSubsteps, ...standaloneSteps];
  const completedSteps = countableSteps.filter(
    (s) => s.status === "done",
  ).length;
  const totalSteps = countableSteps.length;
  const progress = totalSteps > 0 ? (completedSteps / totalSteps) * 100 : 0;

  // Get progress percentage for CircularGauge
  const getGaugePercentage = (step: ProcessStep, isParent: boolean): number => {
    if (step.status === "done") return 100;
    if (step.status === "error") return 100;
    if (step.status === "pending") return 0;

    // Active state - show partial progress for parents
    if (isParent && substepsByParent[step.id]) {
      const children = substepsByParent[step.id];
      const doneCount = children.filter((c) => c.status === "done").length;
      return (doneCount / children.length) * 100;
    }

    return 50; // Active substeps show 50%
  };

  const renderStreamingContent = (step: ProcessStep) => {
    // TLDR streaming
    if (step.id === "tldr" && (streamingAiSummary?.tldr || streamingTldr)) {
      return (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-2 p-3 rounded-xl bg-white/18 border border-white/25 shadow-inner"
        >
          <p className="text-xs text-foreground/90 leading-relaxed">
            {streamingAiSummary?.tldr || streamingTldr}
            {isAiStreaming && (
              <span className="inline-block w-0.5 h-3 bg-primary ml-0.5 animate-pulse" />
            )}
          </p>
        </motion.div>
      );
    }

    // Waiting for AI indicator (or tier progress for long videos)
    if (
      step.id === "summary" &&
      step.status === "active" &&
      isAiStreaming &&
      !streamingAiSummary?.tldr &&
      !streamingAiSummary?.sections?.length
    ) {
      // Show tier progress for long videos (hierarchical/two-pass processing)
      if (tierProgress) {
        return (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-2 p-2.5 rounded-xl bg-white/18 border border-white/25 text-xs"
          >
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-foreground/80 font-medium">
                    {getStageName(tierProgress.stage)}
                  </span>
                  <span className="text-primary/80 font-mono text-[11px]">
                    {tierProgress.progress}%
                  </span>
                </div>
                <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                  <motion.div
                    className="h-full bg-primary/60 rounded-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${tierProgress.progress}%` }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                  />
                </div>
              </div>
            </div>
          </motion.div>
        );
      }
      // Default: simple waiting indicator
      return (
        <div className="mt-2 p-2.5 rounded-xl bg-white/18 border border-white/25 text-xs animate-pulse">
          <span className="text-primary/80">Waiting for AI response...</span>
        </div>
      );
    }

    // Summary sections streaming
    if (
      step.id === "summary" &&
      step.status === "active" &&
      streamingAiSummary?.sections?.length
    ) {
      const lastSection =
        streamingAiSummary.sections[streamingAiSummary.sections.length - 1];
      return (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mt-2 p-2.5 rounded-xl bg-white/18 border border-white/25 text-xs"
        >
          <span className="text-primary/80 font-medium">
            ({streamingAiSummary.sections.length})
          </span>
          <span className="ml-2 font-medium text-foreground/90">
            [{lastSection?.ts || "..."}] {lastSection?.t || "Loading..."}
          </span>
        </motion.div>
      );
    }

    // Legacy section focus
    if (
      step.id === "summary" &&
      !streamingAiSummary?.sections?.length &&
      sectionFocus?.current
    ) {
      return (
        <div className="mt-2 p-2.5 rounded-xl bg-white/18 border border-white/25 text-xs">
          <span className="text-primary/80 font-medium">
            ({sectionFocus.progress})
          </span>
          <span className="ml-1.5 text-foreground/80">
            {sectionFocus.current}
          </span>
        </div>
      );
    }

    // Translation streaming - enhanced with progress bar
    if (
      step.id === "translate-content" &&
      step.status === "active" &&
      translationFocus
    ) {
      // Parse "X/Y" progress format
      const progressParts = (translationFocus.progress || "0/1").split("/");
      const current = parseInt(progressParts[0]) || 0;
      const total = parseInt(progressParts[1]) || 1;
      const percent = total > 0 ? Math.round((current / total) * 100) : 0;

      return (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mt-2 p-2.5 rounded-xl bg-white/18 border border-white/25 text-xs"
        >
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-foreground/80 font-medium">
                  Translating chunk {current}/{total}
                </span>
                <span className="text-primary/80 font-mono text-[11px]">
                  {percent}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-primary/60 rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${percent}%` }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                />
              </div>
            </div>
          </div>
          {translationFocus.chunk && (
            <p className="mt-2 text-[11px] text-foreground/60 font-mono truncate">
              {translationFocus.chunk}
            </p>
          )}
        </motion.div>
      );
    }

    // Action items extraction indicator
    if (
      step.id === "action-items" &&
      step.status === "active"
    ) {
      return (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mt-2 p-2.5 rounded-xl bg-white/18 border border-white/25 text-xs"
        >
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-primary/60 animate-pulse" />
            <span className="text-foreground/80 font-medium">
              Analyzing transcript for action items...
            </span>
          </div>
        </motion.div>
      );
    }

    // Craft progress
    if (
      step.id === "craft" &&
      step.status === "active" &&
      craftProgress &&
      craftProgress.total > 1
    ) {
      return (
        <div className="mt-2 text-xs text-muted-foreground">
          <span className="text-primary/80 font-medium">
            ({craftProgress.current}/{craftProgress.total})
          </span>
          <span className="ml-1.5">{craftProgress.section}</span>
        </div>
      );
    }

    return null;
  };

  return (
    <>
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-lg font-semibold text-white">{title}</h3>
        {/* AI Model Badge */}
        {modelInfo && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/8 border border-white/10">
            {aiProvider === "google" && <GeminiLogo className="size-3.5" />}
            {aiProvider === "openai" && (
              <OpenAILogo className="size-3.5 text-white/70" />
            )}
            {aiProvider === "anthropic" && (
              <Claude.Color className="size-3.5" />
            )}
            <span className="text-[11px] font-medium text-white/70">
              {modelInfo.name}
            </span>
          </div>
        )}
      </div>

      <div className="space-y-1">
        {parentSteps.map((parentStep, parentIndex) => {
          const hasSubsteps = !!substepsByParent[parentStep.id];
          const substeps = substepsByParent[parentStep.id] || [];
          const effectiveStatus = hasSubsteps
            ? getParentStatus(parentStep.id)
            : parentStep.status;
          const effectiveTime = hasSubsteps
            ? getParentTime(parentStep.id)
            : parentStep.time;

          return (
            <motion.div
              key={parentStep.id}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{
                type: "spring",
                stiffness: 300,
                damping: 25,
                delay: parentIndex * 0.05,
              }}
            >
              {/* Parent Step Row */}
              <div
                className={cn(
                  "flex items-center gap-2.5 py-1.5 transition-opacity duration-200",
                  effectiveStatus === "pending" && "opacity-50",
                )}
              >
                {/* CircularGauge Status */}
                <div className="flex-shrink-0">
                  {effectiveStatus === "error" ? (
                    <HugeiconsIcon
                      icon={Cancel01Icon}
                      className="h-4 w-4 text-red-500"
                    />
                  ) : (
                    <CircularGauge
                      percentage={getGaugePercentage(
                        { ...parentStep, status: effectiveStatus },
                        true,
                      )}
                      status={effectiveStatus}
                    />
                  )}
                </div>

                {/* Label - Left aligned */}
                <span
                  className={cn(
                    "flex-1 text-sm font-medium text-left",
                    effectiveStatus === "active" &&
                      "text-foreground font-semibold",
                    effectiveStatus === "done" && "text-muted-foreground",
                    effectiveStatus === "pending" && "text-muted-foreground",
                    effectiveStatus === "error" && "text-red-500",
                  )}
                >
                  {parentStep.label}
                  {effectiveStatus === "active" && "..."}
                </span>

                {/* Time - Right aligned */}
                {effectiveStatus === "active" &&
                  elapsedTimes[parentStep.id] !== undefined && (
                    <span className="text-xs text-primary/80 font-mono tabular-nums">
                      {elapsedTimes[parentStep.id].toFixed(1)}s
                    </span>
                  )}
                {effectiveTime !== undefined && effectiveStatus === "done" && (
                  <span className="text-xs text-muted-foreground font-mono tabular-nums">
                    {effectiveTime.toFixed(1)}s
                  </span>
                )}
              </div>

              {/* Substeps with border-l tree connector */}
              {hasSubsteps && (
                <div className="ml-2 border-l border-border/50 pl-4 space-y-0.5">
                  {substeps.map((substep, substepIndex) => (
                    <motion.div
                      key={substep.id}
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        type: "spring",
                        stiffness: 300,
                        damping: 25,
                        delay: parentIndex * 0.05 + substepIndex * 0.02,
                      }}
                    >
                      <div
                        className={cn(
                          "flex items-center gap-2 py-1 transition-opacity duration-200",
                          substep.status === "pending" && "opacity-50",
                        )}
                      >
                        {/* Substep CircularGauge */}
                        <div className="flex-shrink-0">
                          {substep.status === "error" ? (
                            <HugeiconsIcon
                              icon={Cancel01Icon}
                              className="h-3.5 w-3.5 text-red-500"
                            />
                          ) : (
                            <CircularGauge
                              percentage={getGaugePercentage(substep, false)}
                              status={substep.status}
                              size="sm"
                            />
                          )}
                        </div>

                        {/* Substep Label */}
                        <span
                          className={cn(
                            "flex-1 text-xs text-left",
                            substep.status === "active" && "text-foreground",
                            substep.status === "done" &&
                              "text-muted-foreground",
                            substep.status === "pending" &&
                              "text-muted-foreground",
                            substep.status === "error" && "text-red-500",
                          )}
                        >
                          {substep.label}
                          {substep.status === "active" && "..."}
                        </span>

                        {/* Substep Time */}
                        {substep.status === "active" &&
                          elapsedTimes[substep.id] !== undefined && (
                            <span className="text-[10px] text-primary/70 font-mono tabular-nums">
                              {elapsedTimes[substep.id].toFixed(1)}s
                            </span>
                          )}
                        {substep.time !== undefined &&
                          substep.status === "done" && (
                            <span className="text-[10px] text-muted-foreground font-mono tabular-nums">
                              {substep.time.toFixed(1)}s
                            </span>
                          )}

                        {substep.error && (
                          <span className="text-[10px] text-red-500">
                            {substep.error}
                          </span>
                        )}
                      </div>

                      {/* Streaming content for substeps */}
                      {renderStreamingContent(substep)}
                    </motion.div>
                  ))}
                </div>
              )}

              {/* Streaming content for parent steps without substeps */}
              {!hasSubsteps && renderStreamingContent(parentStep)}

              {/* Error message for parent */}
              {parentStep.error && (
                <span className="ml-6 text-xs text-red-500">
                  {parentStep.error}
                </span>
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Progress Bar */}
      <div className="mt-6">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/40">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-primary to-lime-500"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ type: "spring", bounce: 0, duration: 0.6 }}
          />
        </div>
        <p className="mt-2.5 text-xs text-muted-foreground font-mono tabular-nums">
          {completedSteps} of {totalSteps} steps completed
        </p>
      </div>
    </>
  );
}
