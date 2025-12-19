"use client";

import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { motion, useAnimation, AnimatePresence } from "motion/react";
import { cn } from "@/lib/utils";
import { svgPaths } from "@/lib/logo-paths";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";
import { useVisualModeOptional } from "@/lib/visual-mode";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";

interface YouTubeInputHeroProps {
  value: string;
  onChange: (value: string) => void;
  onValidate?: (url?: string) => void;
  disabled?: boolean;
  className?: string;
  hideIconsForIntro?: boolean;
  isInvalid?: boolean;
  isValidating?: boolean;
  isValidated?: boolean;
  errorMessage?: string;
  detectedType?: "video" | "short" | null;
}

function YouTubeIconStatic() {
  return (
    <svg
      className="block h-[20px] w-[28.57px]"
      fill="none"
      preserveAspectRatio="xMidYMid meet"
      viewBox="0 0 29 20"
    >
      <path d={svgPaths.youtubeBackground} fill="#FF0000" />
      <path d={svgPaths.youtubePlay} fill="white" />
    </svg>
  );
}

function YouTubeShortsIconStatic() {
  return (
    <svg
      className="block h-[24px] w-auto"
      viewBox="0 0 98.94 122.88"
    >
      <path d={svgPaths.youtubeShortsBackground} fill="#f40407" />
      <path d={svgPaths.youtubeShortsPlay} fill="#fff" />
    </svg>
  );
}

function AnimatedYouTubeIcon({ detectedType }: { detectedType?: "video" | "short" | null }) {
  const [showShorts, setShowShorts] = useState(false);

  useEffect(() => {
    // Only animate if no type detected
    if (detectedType) return;

    const interval = setInterval(() => {
      setShowShorts((prev) => !prev);
    }, 1500);
    return () => clearInterval(interval);
  }, [detectedType]);

  // Lock to detected type, or use animation state
  const showShortsIcon = detectedType === "short" || (!detectedType && showShorts);

  return (
    <div className="h-[20px] relative shrink-0 w-[28.57px] flex items-center justify-center">
      <AnimatePresence mode="wait">
        {showShortsIcon ? (
          <motion.div
            key="shorts"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="flex items-center justify-center"
          >
            <YouTubeShortsIconStatic />
          </motion.div>
        ) : (
          <motion.div
            key="youtube"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="flex items-center justify-center"
          >
            <YouTubeIconStatic />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function PasteIcon() {
  return (
    <div className="relative shrink-0 size-[24px]">
      <svg
        className="block size-full"
        fill="none"
        preserveAspectRatio="none"
        viewBox="0 0 24 24"
      >
        <g>
          <path d={svgPaths.pasteClipboard} fill="#9D9FB2" />
          <path
            clipRule="evenodd"
            d={svgPaths.pasteClip}
            fill="#9D9FB2"
            fillRule="evenodd"
          />
        </g>
      </svg>
    </div>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      className={cn("size-6", className)}
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.53 8.53l-5 5a.75.75 0 01-1.06 0l-2.5-2.5a.75.75 0 011.06-1.06L11 13.94l4.47-4.47a.75.75 0 011.06 1.06z"
      />
    </svg>
  );
}

function LoadingIcon() {
  return (
    <svg className="size-6 animate-spin text-gray-400" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="31.4 31.4" />
    </svg>
  );
}

function ClearIcon() {
  return (
    <svg
      className="size-6"
      fill="none"
      viewBox="0 0 24 24"
      stroke="#9D9FB2"
      strokeWidth={2}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6 18L18 6M6 6l12 12"
      />
    </svg>
  );
}

export const YouTubeInputHero = forwardRef<
  HTMLInputElement,
  YouTubeInputHeroProps
>(
  (
    {
      value,
      onChange,
      onValidate,
      disabled,
      className,
      hideIconsForIntro = false,
      isInvalid = false,
      isValidating = false,
      isValidated = false,
      errorMessage,
      detectedType,
    },
    ref,
  ) => {
    const { playHover } = useSoundFeedback();
    const visualMode = useVisualModeOptional();
    const skipLayoutAnimations = visualMode?.isBasicMode ?? false;
    const shakeControls = useAnimation();
    const prevErrorRef = useRef(errorMessage);

    // Trigger shake animation when error message changes (new error)
    useEffect(() => {
      if (isInvalid && errorMessage !== prevErrorRef.current) {
        prevErrorRef.current = errorMessage;
        shakeControls.start({
          x: [0, -10, 10, -10, 10, -5, 5, 0],
          transition: { duration: 0.5 },
        });
      } else if (!isInvalid) {
        prevErrorRef.current = undefined;
      }
    }, [isInvalid, errorMessage, shakeControls]);

    // Show tooltip when invalid
    const showErrorTooltip = isInvalid;

    const handlePaste = useCallback(async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text) {
          onChange(text);
          // Auto-validate after paste button click - pass the pasted text directly
          // since state update from onChange is async
          onValidate?.(text);
        }
      } catch {
        // Clipboard access denied or not supported
      }
    }, [onChange, onValidate]);

    return (
      <div className={cn("w-full max-w-[720px] relative group", className)}>
        {/* Glow effect - changes to red when invalid */}
        <div
          className={cn(
            "absolute inset-0 rounded-full blur-xl transition-all duration-500",
            isInvalid
              ? "bg-red-500/30 group-hover:bg-red-500/40"
              : "bg-white/20 group-hover:bg-white/30",
          )}
        />

        {/* Input container with error tooltip */}
        <Tooltip open={showErrorTooltip}>
          <TooltipTrigger
            render={
              <motion.div
                className={cn(
                  "relative bg-white flex items-center gap-3 sm:gap-4 md:gap-5 px-4 sm:px-5 md:px-6 lg:px-7 py-3 sm:py-3 md:py-4 lg:py-4 rounded-full shadow-lg h-[56px] sm:h-[64px] md:h-[72px] lg:h-[80px] xl:h-[88px]",
                  isInvalid
                    ? "border-2 border-red-500"
                    : "border border-border",
                )}
                whileHover={{ scale: 1.02 }}
                onHoverStart={() => playHover()}
                animate={shakeControls}
                transition={{ duration: 0.2 }}
              >
                {/* Animated YouTube/Shorts Icon with layoutId for shared animation */}
                {!hideIconsForIntro && (
                  <motion.div
                    layoutId={skipLayoutAnimations ? undefined : "youtube-icon"}
                    className="scale-110 sm:scale-125 md:scale-150"
                    onLayoutAnimationStart={() =>
                      console.log(
                        "[YouTubeInputHero] YouTube icon layout animation START",
                      )
                    }
                    onLayoutAnimationComplete={() =>
                      console.log(
                        "[YouTubeInputHero] YouTube icon layout animation COMPLETE",
                      )
                    }
                  >
                    <AnimatedYouTubeIcon detectedType={detectedType} />
                  </motion.div>
                )}

                {/* Input */}
                <input
                  ref={ref}
                  type="text"
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  disabled={disabled}
                  placeholder="https://www.youtube.com/watch?v=.."
                  className="flex-1 bg-transparent border-none outline-none text-gray-900 text-base sm:text-lg md:text-xl lg:text-2xl placeholder:text-gray-400 truncate font-normal disabled:opacity-50"
                />

                {/* Action buttons */}
                <div className="flex items-center gap-1">
                  {/* Loading indicator */}
                  {isValidating && <LoadingIcon />}
                  
                  {!value ? (
                    // Empty state - show paste button
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <button
                            type="button"
                            onClick={handlePaste}
                            disabled={disabled}
                            className="hover:bg-gray-100 p-1.5 rounded-full transition-colors disabled:opacity-50"
                            aria-label="Paste from clipboard"
                          >
                            <PasteIcon />
                          </button>
                        }
                      />
                      <TooltipContent side="bottom" sideOffset={8}>
                        Paste from clipboard
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    // Has value - show check (if not validated) + clear
                    <>
                      {/* Check button - only show when not validated and not validating */}
                      {!isValidated && !isValidating && !isInvalid && onValidate && (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <button
                                type="button"
                                onClick={() => onValidate()}
                                disabled={disabled}
                                className="hover:bg-gray-100 p-1.5 rounded-full transition-colors disabled:opacity-50"
                                aria-label="Validate URL"
                              >
                                <CheckIcon className="text-gray-400 hover:text-gray-600" />
                              </button>
                            }
                          />
                          <TooltipContent side="bottom" sideOffset={8}>
                            Validate URL
                          </TooltipContent>
                        </Tooltip>
                      )}
                      
                      {/* Clear button - always show when has value */}
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <button
                              type="button"
                              onClick={() => onChange("")}
                              disabled={disabled}
                              className="hover:bg-gray-100 p-1.5 rounded-full transition-colors disabled:opacity-50"
                              aria-label="Clear input"
                            >
                              <ClearIcon />
                            </button>
                          }
                        />
                        <TooltipContent side="bottom" sideOffset={8}>
                          Clear
                        </TooltipContent>
                      </Tooltip>
                    </>
                  )}
                </div>
              </motion.div>
            }
          />
          <TooltipContent
            side="bottom"
            sideOffset={12}
            className="bg-red-500 text-white border-red-600"
          >
            <p className="font-medium">
              {errorMessage || "Only YouTube links are supported"}
            </p>
          </TooltipContent>
        </Tooltip>
      </div>
    );
  },
);

YouTubeInputHero.displayName = "YouTubeInputHero";

export default YouTubeInputHero;
