"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { HugeiconsIcon } from "@hugeicons/react";
import { ClipboardIcon, Tick01Icon } from "@hugeicons-pro/core-solid-rounded";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";

interface CopyButtonProps {
  text: string;
  label?: string;
  size?: "sm" | "default" | "lg";
  variant?: "default" | "outline" | "ghost";
  className?: string;
}

export function CopyButton({
  text,
  label = "Copy",
  size = "sm",
  variant = "outline",
  className,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const { playCopy } = useSoundFeedback();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTooltipOpen(true); // Force tooltip open on copy
      playCopy();

      // Revert after 1.5 seconds
      setTimeout(() => {
        setCopied(false);
        setTooltipOpen(false);
      }, 1500);
    } catch (error) {
      console.error("Failed to copy:", error);
      setCopied(false);
    }
  };

  // Icon-only mode when label is empty
  const isIconOnly = !label;

  const button = (
    <Button
      onClick={handleCopy}
      size={size}
      variant={variant}
      className={className}
      aria-label={copied ? "Copied to clipboard" : "Copy to clipboard"}
    >
      <HugeiconsIcon
        icon={copied ? Tick01Icon : ClipboardIcon}
        className={isIconOnly ? "h-4 w-4" : "mr-2 h-4 w-4"}
      />
      {!isIconOnly && (copied ? "Copied!" : label)}
    </Button>
  );

  // Wrap with tooltip for icon-only mode
  if (isIconOnly) {
    return (
      <Tooltip
        open={tooltipOpen}
        onOpenChange={(open) => {
          // Allow hover to open, but don't close while copied
          if (!copied) setTooltipOpen(open);
        }}
      >
        <TooltipTrigger render={button} />
        <TooltipContent side="top">
          {copied ? "Copied!" : "Copy to clipboard"}
        </TooltipContent>
      </Tooltip>
    );
  }

  return button;
}
