"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
} from "@hugeicons-pro/core-solid-rounded";
import type { UsageReport } from "@/hooks/useProcessStream";

interface CostDisplayProps {
  usage: UsageReport;
}

function formatCost(cost: number): string {
  if (cost < 0.0001) {
    return "<$0.0001";
  }
  if (cost < 0.01) {
    return `$${cost.toFixed(4)}`;
  }
  if (cost < 1) {
    return `$${cost.toFixed(3)}`;
  }
  return `$${cost.toFixed(2)}`;
}

function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    return `${(tokens / 1_000).toFixed(1)}k`;
  }
  return tokens.toString();
}

function formatRate(per1M: number): string {
  if (per1M < 0.01) {
    return `$${per1M.toFixed(4)}/1M`;
  }
  if (per1M < 1) {
    return `$${per1M.toFixed(3)}/1M`;
  }
  return `$${per1M.toFixed(2)}/1M`;
}

export function CostDisplay({ usage }: CostDisplayProps) {
  const [expanded, setExpanded] = useState(false);

  const hasTranslation = usage.breakdown.translation !== null;
  const hasSummary = usage.breakdown.summary !== null;

  return (
    <div className="mt-4 rounded-xl bg-muted/30 border border-border/50">
      {/* Inline summary - always visible */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-muted/50 transition-colors rounded-xl"
      >
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            AI Usage: ~{formatCost(usage.totalCost)} estimated
          </span>
          <span className="text-[10px] text-muted-foreground/60">
            ({formatTokens(usage.totalInputTokens + usage.totalOutputTokens)}{" "}
            tokens)
          </span>
        </div>
        {expanded ? (
          <HugeiconsIcon
            icon={ArrowUp01Icon}
            className="h-4 w-4 text-muted-foreground"
          />
        ) : (
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            className="h-4 w-4 text-muted-foreground"
          />
        )}
      </button>

      {/* Expandable details */}
      {expanded && (
        <div className="px-4 pb-4 pt-1 border-t border-border/30 space-y-3">
          {/* Model info */}
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Model:</span>
            <span className="font-medium">{usage.model}</span>
            <span className="text-muted-foreground/60">({usage.provider})</span>
          </div>

          {/* Pricing rates */}
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span>Input: {formatRate(usage.inputPer1M)}</span>
            <span>Output: {formatRate(usage.outputPer1M)}</span>
          </div>

          {/* Breakdown table */}
          <div className="text-xs">
            <table className="w-full">
              <thead>
                <tr className="text-muted-foreground border-b border-border/30">
                  <th className="text-left py-1 font-medium">Task</th>
                  <th className="text-right py-1 font-medium">Input</th>
                  <th className="text-right py-1 font-medium">Output</th>
                  <th className="text-right py-1 font-medium">Cost</th>
                </tr>
              </thead>
              <tbody>
                {hasSummary && usage.breakdown.summary && (
                  <tr>
                    <td className="py-1">Summary</td>
                    <td className="text-right text-muted-foreground">
                      {formatTokens(usage.breakdown.summary.inputTokens)}
                    </td>
                    <td className="text-right text-muted-foreground">
                      {formatTokens(usage.breakdown.summary.outputTokens)}
                    </td>
                    <td className="text-right font-medium">
                      {formatCost(usage.breakdown.summary.cost)}
                    </td>
                  </tr>
                )}
                {hasTranslation && usage.breakdown.translation && (
                  <tr>
                    <td className="py-1">Translation</td>
                    <td className="text-right text-muted-foreground">
                      {formatTokens(usage.breakdown.translation.inputTokens)}
                    </td>
                    <td className="text-right text-muted-foreground">
                      {formatTokens(usage.breakdown.translation.outputTokens)}
                    </td>
                    <td className="text-right font-medium">
                      {formatCost(usage.breakdown.translation.cost)}
                    </td>
                  </tr>
                )}
                <tr className="border-t border-border/30 font-medium">
                  <td className="py-1">Total</td>
                  <td className="text-right">
                    {formatTokens(usage.totalInputTokens)}
                  </td>
                  <td className="text-right">
                    {formatTokens(usage.totalOutputTokens)}
                  </td>
                  <td className="text-right text-primary">
                    ~{formatCost(usage.totalCost)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Disclaimer */}
          <p className="text-[10px] text-muted-foreground/60 italic">
            Estimated based on model pricing. Actual costs may vary.
          </p>
        </div>
      )}
    </div>
  );
}
