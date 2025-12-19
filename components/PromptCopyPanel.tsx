"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { CopyButton } from "./CopyButton";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { OpenAI, Claude, Gemini } from "@lobehub/icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  FileEditIcon,
  InformationCircleIcon,
  ArrowDown01Icon,
  GlobalIcon,
  TextAlignLeftIcon,
  ChartColumnIcon,
  CheckListIcon,
} from "@hugeicons-pro/core-solid-rounded";
import type { GeneratedPrompt } from "@/lib/prompts/generator";

interface PromptCopyPanelProps {
  mcpPrompts?: GeneratedPrompt[]; // NEW: Array of focused prompts
  mcpPrompt?: GeneratedPrompt; // Legacy: single unified prompt
  manualPrompts?: GeneratedPrompt[];
  craftMcpUrl?: string;
  prompts?: GeneratedPrompt[]; // Legacy fallback
}

export function PromptCopyPanel({
  mcpPrompts,
  mcpPrompt,
  manualPrompts,
  prompts,
}: PromptCopyPanelProps) {
  const [activeTab, setActiveTab] = useState<"mcp" | "manual">("mcp");

  // Normalize prompts - prefer new array format
  const effectiveMcpPrompts = mcpPrompts || (mcpPrompt ? [mcpPrompt] : []);
  const effectiveManualPrompts = manualPrompts || prompts || [];
  const hasMcpPrompts = effectiveMcpPrompts.length > 0;
  const hasManualPrompts = effectiveManualPrompts.length > 0;

  // Debug logging for MCP prompts data flow
  console.log("[PromptCopyPanel] Received props:", {
    mcpPromptsCount: mcpPrompts?.length,
    mcpPromptIds: mcpPrompts?.map(p => p.id),
    hasMcpPrompt: !!mcpPrompt,
    manualPromptsCount: manualPrompts?.length,
    effectiveMcpPromptsCount: effectiveMcpPrompts.length,
  });

  if (!hasMcpPrompts && !hasManualPrompts) {
    return null;
  }

  // If only manual prompts, show simplified manual-only view
  if (!hasMcpPrompts) {
    return <ManualOnlyPanel prompts={effectiveManualPrompts} />;
  }

  return (
    <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
      {/* Header */}
      <div className="px-6 pt-6 pb-4 text-center">
        <h3 className="text-lg font-semibold text-white">Copy AI Prompts</h3>
        <p className="text-sm text-white/50 mt-1">
          Use your AI subscription to fill the note
        </p>
      </div>

      {/* Segmented Control */}
      <div className="px-5 pb-4">
        <div className="relative flex p-1 rounded-xl bg-white/5">
          {/* Sliding indicator */}
          <motion.div
            layoutId="prompt-tab-indicator"
            className="absolute inset-y-1 rounded-lg bg-white/10"
            style={{
              width: "calc(50% - 4px)",
              left: activeTab === "mcp" ? 4 : "calc(50%)",
            }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
          />

          <button
            onClick={() => setActiveTab("mcp")}
            className={cn(
              "relative z-10 flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors rounded-lg",
              activeTab === "mcp" ? "text-white" : "text-white/50"
            )}
          >
            <Image
              src="/assets/craft-icon.png"
              alt="Craft"
              width={20}
              height={20}
              className="size-5 object-contain"
            />
            MCP
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/20 text-primary font-medium">
              Recommended
            </span>
          </button>

          <button
            onClick={() => setActiveTab("manual")}
            className={cn(
              "relative z-10 flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors rounded-lg",
              activeTab === "manual" ? "text-white" : "text-white/50"
            )}
          >
            <HugeiconsIcon icon={FileEditIcon} className="size-4" />
            Manual
            <span className="text-xs text-white/40">
              {effectiveManualPrompts.length}
            </span>
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        {activeTab === "mcp" && hasMcpPrompts && (
          <motion.div
            key="mcp"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
          >
            <McpTabContent prompts={effectiveMcpPrompts} />
          </motion.div>
        )}

        {activeTab === "manual" && hasManualPrompts && (
          <motion.div
            key="manual"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
          >
            <ManualTabContent prompts={effectiveManualPrompts} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer: AI Provider Links */}
      <div className="px-6 py-4 border-t border-white/5 flex items-center justify-center gap-4">
        <a
          href="https://chat.openai.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 text-sm text-white/40 hover:text-white/70 transition-colors"
        >
          <OpenAI size={18} />
          ChatGPT
        </a>
        <span className="text-white/20">•</span>
        <a
          href="https://claude.ai"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 text-sm text-white/40 hover:text-white/70 transition-colors"
        >
          <Claude.Color size={18} />
          Claude
        </a>
        <span className="text-white/20">•</span>
        <a
          href="https://gemini.google.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 text-sm text-white/40 hover:text-white/70 transition-colors"
        >
          <Gemini.Color size={18} />
          Gemini
        </a>
      </div>
    </div>
  );
}

// Helper: Get icon based on prompt type
function getPromptIcon(prompt: GeneratedPrompt) {
  if (prompt.title.includes("TL;DR")) return TextAlignLeftIcon;
  if (prompt.title.includes("AI Summary")) return ChartColumnIcon;
  if (prompt.title.includes("Action")) return CheckListIcon;
  if (prompt.category === "mcp-translation") return GlobalIcon;
  return FileEditIcon;
}

// MCP Tab Content - Shows array of focused prompts with sections
function McpTabContent({ prompts }: { prompts: GeneratedPrompt[] }) {
  // Group prompts by category
  const summaryPrompts = prompts.filter(
    (p) => p.category === "mcp-summary" || p.category === "mcp"
  );
  const actionPrompts = prompts.filter((p) => p.category === "mcp-action");
  const translationPrompts = prompts.filter(
    (p) => p.category === "mcp-translation"
  );

  const startIndexForTranslation = summaryPrompts.length + actionPrompts.length + 1;

  return (
    <div className="px-5 pb-5 space-y-4">
      <motion.div
        className="space-y-3"
        initial="hidden"
        animate="visible"
        variants={{
          hidden: {},
          visible: { transition: { staggerChildren: 0.05 } },
        }}
      >
        {/* Summary Prompts */}
        {summaryPrompts.map((prompt, index) => (
          <PromptAccordionCard
            key={prompt.id}
            prompt={prompt}
            index={index + 1}
            icon={getPromptIcon(prompt)}
            defaultExpanded={index === 0}
          />
        ))}

        {/* Action Items Prompts */}
        {actionPrompts.map((prompt, index) => (
          <PromptAccordionCard
            key={prompt.id}
            prompt={prompt}
            index={summaryPrompts.length + index + 1}
            icon={getPromptIcon(prompt)}
          />
        ))}

        {/* Translation Prompts - Grouped UI */}
        {translationPrompts.length > 0 && (
          translationPrompts.length > 1 ? (
            <TranslationGroup 
              prompts={translationPrompts} 
              startIndex={startIndexForTranslation} 
            />
          ) : (
            <PromptAccordionCard
              key={translationPrompts[0].id}
              prompt={translationPrompts[0]}
              index={startIndexForTranslation}
              icon={GlobalIcon}
            />
          )
        )}
      </motion.div>

      {/* Compact instruction with inline links */}
      <p className="text-sm text-white/50 text-center">
        Set up MCP in{" "}
        <a
          href="https://www.craft.do/imagine/guide/mcp/claude"
          target="_blank"
          rel="noopener noreferrer"
          className="text-white/70 hover:text-white underline underline-offset-2"
        >
          Claude
        </a>
        ,{" "}
        <a
          href="https://www.craft.do/imagine/guide/mcp/chatgpt"
          target="_blank"
          rel="noopener noreferrer"
          className="text-white/70 hover:text-white underline underline-offset-2"
        >
          ChatGPT
        </a>
        {" or "}
        <a
          href="https://www.craft.do/imagine/guide/mcp/mcp"
          target="_blank"
          rel="noopener noreferrer"
          className="text-white/70 hover:text-white underline underline-offset-2"
        >
          other MCPs
        </a>
        , then paste prompts in order
      </p>
    </div>
  );
}

// Collapsible Translation Group - Groups multiple translation chunks
function TranslationGroup({ 
  prompts, 
  startIndex 
}: { 
  prompts: GeneratedPrompt[]; 
  startIndex: number;
}) {
  const [isExpanded, setIsExpanded] = useState(true);
  
  // Extract language name from first prompt title (e.g., "French (Part 1/5)" -> "French")
  const langMatch = prompts[0]?.title?.match(/^([^(]+)/);
  const langName = langMatch ? langMatch[1].trim() : "Translation";

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 8 },
        visible: { opacity: 1, y: 0 },
      }}
      className="rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden"
    >
      {/* Group Header */}
      <button 
        onClick={() => setIsExpanded(!isExpanded)} 
        className="w-full flex items-center justify-between p-4 hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-3">
          <HugeiconsIcon icon={GlobalIcon} className="size-4 text-white/50" />
          <span className="text-sm font-medium text-white">Translation to {langName}</span>
          <Tooltip>
            <TooltipTrigger onClick={(e) => e.stopPropagation()}>
              <HugeiconsIcon
                icon={InformationCircleIcon}
                className="size-3.5 text-white/30 hover:text-white/50 transition-colors shrink-0"
              />
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-xs">
              Long videos are split into chunks for better AI results. Copy and paste each part in order.
            </TooltipContent>
          </Tooltip>
        </div>
        <div className="flex items-center gap-3">
          {/* Progress dots */}
          <div className="flex gap-1">
            {prompts.map((_, i) => (
              <div key={i} className="size-1.5 rounded-full bg-white/25" />
            ))}
          </div>
          <span className="text-xs text-white/40">{prompts.length} parts</span>
          <HugeiconsIcon 
            icon={ArrowDown01Icon} 
            className={cn(
              "size-4 text-white/40 transition-transform duration-200",
              isExpanded && "rotate-180"
            )} 
          />
        </div>
      </button>
      
      {/* Chunk rows */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="border-t border-white/5 divide-y divide-white/5"
          >
            {prompts.map((prompt, i) => (
              <CompactChunkRow 
                key={prompt.id} 
                prompt={prompt} 
                index={startIndex + i} 
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// Compact row for each translation chunk
function CompactChunkRow({ 
  prompt, 
  index 
}: { 
  prompt: GeneratedPrompt; 
  index: number;
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3 hover:bg-white/[0.02] transition-colors">
      <div className="flex items-center gap-3">
        <span className="text-xs font-medium text-white/40 w-5">{index}.</span>
        <span className="text-sm text-white/70">
          Part {prompt.chunkInfo?.index ?? 1}/{prompt.chunkInfo?.total ?? 1}
        </span>
        {prompt.chunkInfo && (
          <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 text-white/50 border-white/10">
            {prompt.chunkInfo.startTimestamp} - {prompt.chunkInfo.endTimestamp}
          </Badge>
        )}
      </div>
      <CopyButton
        text={prompt.content}
        label=""
        size="sm"
        variant="ghost"
        className="h-8 w-8 p-0 shrink-0 active:scale-[0.97] transition-transform"
      />
    </div>
  );
}

// Unified Accordion Card for all prompts (MCP + Manual)
function PromptAccordionCard({
  prompt,
  index,
  icon,
  defaultExpanded = false,
}: {
  prompt: GeneratedPrompt;
  index: number;
  icon: typeof FileEditIcon;
  defaultExpanded?: boolean;
}) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 8 },
        visible: { opacity: 1, y: 0 },
      }}
      className="rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden"
    >
      {/* Header - clickable to toggle */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between p-4 hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <HugeiconsIcon icon={icon} className="size-4 text-white/50 shrink-0" />
          <span className="text-sm font-medium text-white truncate">
            {prompt.title}
          </span>
          <Tooltip>
            <TooltipTrigger onClick={(e) => e.stopPropagation()}>
              <HugeiconsIcon
                icon={InformationCircleIcon}
                className="size-3.5 text-white/30 hover:text-white/50 transition-colors shrink-0"
              />
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-xs">
              {prompt.description}
            </TooltipContent>
          </Tooltip>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div onClick={(e) => e.stopPropagation()}>
            <CopyButton
              text={prompt.content}
              label=""
              size="sm"
              variant="ghost"
              className="h-8 w-8 p-0 active:scale-[0.97] transition-transform"
            />
          </div>
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            className={cn(
              "size-4 text-white/40 transition-transform duration-200",
              isExpanded && "rotate-180"
            )}
          />
        </div>
      </button>

      {/* Expandable content */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <pre className="border-t border-white/5 p-4 text-sm text-white/70 font-mono whitespace-pre-wrap text-left max-h-40 overflow-auto bg-zinc-900/50 leading-relaxed">
              {prompt.content}
            </pre>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// Manual Tab Content - Accordion cards
function ManualTabContent({ prompts }: { prompts: GeneratedPrompt[] }) {
  // Check if there are chunked translation prompts
  const translationPrompts = prompts.filter((p) => p.chunkInfo);
  const hasMultipleTranslationChunks = translationPrompts.length > 1;
  
  // Separate non-translation and translation prompts for grouped display
  const nonTranslationPrompts = prompts.filter((p) => !p.chunkInfo);
  
  return (
    <div className="px-5 pb-5 space-y-3">
      {/* Guidance Card - Glass morphism with accent */}
      <div className="relative overflow-hidden rounded-xl bg-white/[0.04] backdrop-blur-sm border border-white/10 p-4">
        {/* Subtle gradient accent */}
        <div className="absolute inset-0 bg-gradient-to-r from-purple-500/5 via-transparent to-blue-500/5 pointer-events-none" />
        
        <div className="relative flex items-center justify-between gap-3">
          {/* Step 1 */}
          <div className="flex-1 flex flex-col items-center gap-1.5">
            <div className="flex items-center justify-center size-7 rounded-full bg-purple-500/20 ring-1 ring-purple-500/30">
              <span className="text-xs font-semibold text-purple-300">1</span>
            </div>
            <span className="text-[11px] text-white/60 text-center leading-tight">Copy prompt</span>
          </div>
          
          {/* Connector */}
          <div className="flex-shrink-0 w-8 h-px bg-gradient-to-r from-purple-500/30 to-blue-500/30" />
          
          {/* Step 2 */}
          <div className="flex-1 flex flex-col items-center gap-1.5">
            <div className="flex items-center justify-center size-7 rounded-full bg-blue-500/20 ring-1 ring-blue-500/30">
              <span className="text-xs font-semibold text-blue-300">2</span>
            </div>
            <span className="text-[11px] text-white/60 text-center leading-tight">Add transcript<br/>from Craft</span>
          </div>
          
          {/* Connector */}
          <div className="flex-shrink-0 w-8 h-px bg-gradient-to-r from-blue-500/30 to-emerald-500/30" />
          
          {/* Step 3 */}
          <div className="flex-1 flex flex-col items-center gap-1.5">
            <div className="flex items-center justify-center size-7 rounded-full bg-emerald-500/20 ring-1 ring-emerald-500/30">
              <span className="text-xs font-semibold text-emerald-300">3</span>
            </div>
            <span className="text-[11px] text-white/60 text-center leading-tight">Paste in AI</span>
          </div>
        </div>
      </div>

      <motion.div
        className="space-y-3"
        initial="hidden"
        animate="visible"
        variants={{
          hidden: {},
          visible: { transition: { staggerChildren: 0.05 } },
        }}
      >
        {/* Non-translation prompts */}
        {nonTranslationPrompts.map((prompt, index) => (
          <PromptAccordionCard
            key={prompt.id}
            prompt={prompt}
            index={index + 1}
            icon={getPromptIcon(prompt)}
            defaultExpanded={index === 0}
          />
        ))}
        
        {/* Translation prompts - grouped if multiple */}
        {hasMultipleTranslationChunks ? (
          <ManualTranslationGroup
            prompts={translationPrompts}
            startIndex={nonTranslationPrompts.length + 1}
          />
        ) : (
          translationPrompts.map((prompt, index) => (
            <PromptAccordionCard
              key={prompt.id}
              prompt={prompt}
              index={nonTranslationPrompts.length + index + 1}
              icon={GlobalIcon}
            />
          ))
        )}
      </motion.div>
    </div>
  );
}

// Manual Translation Group - similar to MCP but for manual mode
function ManualTranslationGroup({
  prompts,
  startIndex,
}: {
  prompts: GeneratedPrompt[];
  startIndex: number;
}) {
  const [isExpanded, setIsExpanded] = useState(true);
  
  // Extract language name from first prompt title (e.g., "German (Part 1/5)" -> "German")
  const langMatch = prompts[0]?.title?.match(/^([^(]+)/);
  const langName = langMatch ? langMatch[1].trim() : "Translation";

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 8 },
        visible: { opacity: 1, y: 0 },
      }}
      className="rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden"
    >
      {/* Group Header */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between p-4 hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-3">
          <HugeiconsIcon icon={GlobalIcon} className="size-4 text-white/50" />
          <span className="text-sm font-medium text-white">Translation to {langName}</span>
          <Tooltip>
            <TooltipTrigger onClick={(e) => e.stopPropagation()}>
              <HugeiconsIcon
                icon={InformationCircleIcon}
                className="size-3.5 text-white/30 hover:text-white/50 transition-colors shrink-0"
              />
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-xs">
              Long transcripts are chunked for better AI results. Copy each part in order.
            </TooltipContent>
          </Tooltip>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex gap-1">
            {prompts.map((_, i) => (
              <div key={i} className="size-1.5 rounded-full bg-white/25" />
            ))}
          </div>
          <span className="text-xs text-white/40">{prompts.length} parts</span>
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            className={cn(
              "size-4 text-white/40 transition-transform duration-200",
              isExpanded && "rotate-180"
            )}
          />
        </div>
      </button>

      {/* Chunk rows */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="border-t border-white/5 divide-y divide-white/5"
          >
            {prompts.map((prompt, i) => (
              <ManualChunkRow
                key={prompt.id}
                prompt={prompt}
                index={startIndex + i}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// Manual chunk row with expandable content
function ManualChunkRow({
  prompt,
  index,
}: {
  prompt: GeneratedPrompt;
  index: number;
}) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="hover:bg-white/[0.02] transition-colors">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between px-4 py-3"
      >
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-white/40 w-5">{index}.</span>
          <span className="text-sm text-white/70">
            Part {prompt.chunkInfo?.index ?? 1}/{prompt.chunkInfo?.total ?? 1}
          </span>
          {prompt.chunkInfo && (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 text-white/50 border-white/10">
              {prompt.chunkInfo.startTimestamp} - {prompt.chunkInfo.endTimestamp}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div onClick={(e) => e.stopPropagation()}>
            <CopyButton
              text={prompt.content}
              label=""
              size="sm"
              variant="ghost"
              className="h-8 w-8 p-0 shrink-0 active:scale-[0.97] transition-transform"
            />
          </div>
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            className={cn(
              "size-3.5 text-white/30 transition-transform duration-200",
              isExpanded && "rotate-180"
            )}
          />
        </div>
      </button>
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <pre className="mx-4 mb-3 p-3 text-xs text-white/60 font-mono whitespace-pre-wrap text-left max-h-32 overflow-auto bg-zinc-900/50 rounded-lg leading-relaxed">
              {prompt.content}
            </pre>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Simplified panel when no MCP prompt available (manual-only)
function ManualOnlyPanel({ prompts }: { prompts: GeneratedPrompt[] }) {
  return (
    <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
      <div className="px-6 pt-6 pb-4 text-center">
        <h3 className="text-lg font-semibold text-white">Copy AI Prompts</h3>
        <p className="text-sm text-white/50 mt-1">
          Paste in ChatGPT, Claude, or Gemini
        </p>
      </div>

      <div className="px-5 pb-5 space-y-3">
        <motion.div
          className="space-y-3"
          initial="hidden"
          animate="visible"
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: 0.05 } },
          }}
        >
          {prompts.map((prompt, index) => (
            <PromptAccordionCard
              key={prompt.id}
              prompt={prompt}
              index={index + 1}
              icon={getPromptIcon(prompt)}
              defaultExpanded={index === 0}
            />
          ))}
        </motion.div>
      </div>

      {/* Footer */}
      <div className="px-6 py-4 border-t border-white/5 flex items-center justify-center gap-4">
        <a
          href="https://chat.openai.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 text-sm text-white/40 hover:text-white/70 transition-colors"
        >
          <OpenAI size={20} />
          ChatGPT
        </a>
        <span className="text-white/20">•</span>
        <a
          href="https://claude.ai"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 text-sm text-white/40 hover:text-white/70 transition-colors"
        >
          <Claude.Color size={20} />
          Claude
        </a>
        <span className="text-white/20">•</span>
        <a
          href="https://gemini.google.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 text-sm text-white/40 hover:text-white/70 transition-colors"
        >
          <Gemini.Color size={20} />
          Gemini
        </a>
      </div>
    </div>
  );
}
