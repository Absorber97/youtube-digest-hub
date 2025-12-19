"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import Image from "next/image";
import { svgPaths } from "@/lib/logo-paths";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useVisualModeOptional } from "@/lib/visual-mode";

// State-specific greetings
const STATE_GREETINGS = {
  idle: [
    "Hi! I'm Craftie! ✨",
    "Paste a video link! 🎬",
    "Ready when you are! 🚀",
    "Let's make notes! 📝",
    "I'll help you learn! 💡",
  ],
  validating: [
    "Ooh let me see! 👀",
    "Checking that link... 🔍",
    "One sec! ⏳",
    "*squints at URL* 🧐",
  ],
  ready: [
    "Nice pick! 🎯",
    "Good video choice! 👌",
    "This looks interesting! 📺",
    "Ready to roll! 🎬",
    "Hit that button! ▶️",
  ],
  processing: [
    "Working on it! 💪",
    "*typing furiously* ⌨️",
    "Almost there... 🏃",
    "Making magic happen! ✨",
    "Shhh I'm concentrating 🤫",
  ],
  complete: [
    "Done! Nailed it! 🎉",
    "Your note is ready! 📝",
    "Ta-daaa! ✨",
    "*happy dance* 💃",
    "Easy peasy! 😎",
  ],
  error: [
    "Oops! Something broke 😅",
    "Hmm that didn't work 🤔",
    "Let's try again? 🔄",
    "*confused noises* 😵",
  ],
};

// Random idle chatter
const IDLE_CHATTER = [
  // Playful reactions
  "Ooh, a visitor! 👀",
  "You found me! 🙈",
  "*happy wiggle* 💃",
  "Boop! 👉👈",
  "Hehe~ 🤭",
  "Let's gooo! 🎉",
  "I love videos! 📺",
  "Notes go brrrr 🌀",
  "*excited noises* ✨",
  "Pick me! Pick me! 🙋",
  "Craft time! ⚡",
  "YouTube + Craft = 💜",
  "Summarize ALL the things!",
  "I don't bite! 🐱",
  "Your note buddy! 🤝",
  // Quirky idle chatter
  "Still here btw 👋",
  "*yawns cutely* 😴",
  "Psst... paste a link!",
  "I can wait... ⏰",
  "Thinking about notes 💭",
  "*stares at input box* 👁️",
  "Any video works! 🎯",
  "I'm patient! ...mostly 😅",
  "Don't be shy~ 🌸",
  "*taps screen* Hello? 📱",
  "Tutorials? Vlogs? Music? 🎵",
  "Knowledge awaits! 🧠",
  "Copy. Paste. Magic! ✨",
  "Ctrl+V is your friend 🤓",
  "I believe in you! 💪",
  "*does a little dance* 🕺",
  "Notes > chaos 📋",
  "Feed me videos! 🍽️",
  "So many videos, so little time",
  "*blinks expectantly* 👁️👁️",
  "You + Me = Great Notes",
  "Procrastinating? Same 😌",
  "*vibrates with excitement*",
  "TL;DW? I gotchu! 📖",
  "Plot twist: I'm helpful 🎭",
  "What're we watching? 🍿",
  "*bounces impatiently* 🦘",
  "The input box is lonely 🥺",
  "I promise I'm fast! ⚡",
  "Learning is fun! ...right? 📚",
  "Is it snack time yet? 🍪",
  "*peeks at your screen* 👁️",
  "I've got all day~ ☕",
  "Videos are my jam 🍓",
  "Note-taking champion! 🏆",
];

// Welcome messages shown after intro transition
const WELCOME_MESSAGES = [
  "Welcome! Let's create! ✨",
  "Yay, you're here! 🎉",
  "Ready to take notes! 📝",
  "Let's gooo! 🚀",
  "So happy to see you! 💜",
  "Adventure awaits! 🗺️",
  "Time to learn! 🧠",
  "*excited bounce* 🦘",
  "Your note buddy is ready! 🤝",
  "Let's make magic! ✨",
  "Hello, friend! 👋",
  "We're gonna have fun! 🎊",
  "Notes incoming! 📥",
  "*does happy spin* 🌀",
  "The journey begins! 🌟",
];

export type WorkflowState = keyof typeof STATE_GREETINGS;

interface AnimatedLogoProps {
  className?: string;
  workflowState?: WorkflowState;
  layoutId?: string;
  showWelcome?: boolean;
  /** Force show bubble with this message (for intro screen) */
  forceBubbleMessage?: string;
  /** Extra offset for bubble when logo is scaled (in pixels) */
  bubbleOffsetTop?: number;
  /** Debug callback for layout animation start */
  onLayoutAnimationStart?: () => void;
  /** Debug callback for layout animation complete */
  onLayoutAnimationComplete?: () => void;
}

export function AnimatedLogo({
  className,
  workflowState = "idle",
  layoutId,
  showWelcome = false,
  forceBubbleMessage,
  bubbleOffsetTop = 0,
  onLayoutAnimationStart,
  onLayoutAnimationComplete,
}: AnimatedLogoProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [showBubble, setShowBubble] = useState(false);
  const [greeting, setGreeting] = useState(STATE_GREETINGS.idle[0]);

  // If forceBubbleMessage is provided, use it and always show
  const displayMessage = forceBubbleMessage ?? greeting;
  const shouldShowBubble = forceBubbleMessage ? true : showBubble;
  const { playHover } = useSoundFeedback();
  const prefersReducedMotion = useReducedMotion();
  const visualMode = useVisualModeOptional();
  const isBasicMode = visualMode?.isBasicMode ?? false;
  const autoHideTimer = useRef<NodeJS.Timeout | null>(null);
  const prevWorkflowState = useRef<WorkflowState>(workflowState);

  const getRandomFromArray = useCallback((arr: string[]) => {
    return arr[Math.floor(Math.random() * arr.length)];
  }, []);

  const getRandomIdleChatter = useCallback(() => {
    return getRandomFromArray(IDLE_CHATTER);
  }, [getRandomFromArray]);

  const getStateGreeting = useCallback(
    (state: WorkflowState) => {
      return getRandomFromArray(STATE_GREETINGS[state]);
    },
    [getRandomFromArray],
  );

  // Show greeting when workflow state changes
  useEffect(() => {
    if (workflowState !== prevWorkflowState.current) {
      prevWorkflowState.current = workflowState;
      // Using setTimeout to avoid synchronous setState in effect (lint rule)
      const timer = setTimeout(() => {
        setGreeting(getStateGreeting(workflowState));
        setShowBubble(true);
      }, 0);
      // Auto-hide after 3.5 seconds
      if (autoHideTimer.current) clearTimeout(autoHideTimer.current);
      autoHideTimer.current = setTimeout(() => setShowBubble(false), 3500);
      return () => clearTimeout(timer);
    }
  }, [workflowState, getStateGreeting]);

  // Show welcome message when arriving from intro
  useEffect(() => {
    if (showWelcome) {
      const timer = setTimeout(() => {
        setGreeting(getRandomFromArray(WELCOME_MESSAGES));
        setShowBubble(true);
        // Auto-hide after 4 seconds
        if (autoHideTimer.current) clearTimeout(autoHideTimer.current);
        autoHideTimer.current = setTimeout(() => setShowBubble(false), 4000);
      }, 600); // Wait for layout animation to settle
      return () => clearTimeout(timer);
    }
  }, [showWelcome, getRandomFromArray]);

  // Auto-popup at random intervals (only in idle state)
  useEffect(() => {
    if (workflowState !== "idle") return;

    const showRandomGreeting = () => {
      if (!isHovered) {
        setGreeting(getRandomIdleChatter());
        setShowBubble(true);
        // Auto-hide after 3 seconds
        if (autoHideTimer.current) clearTimeout(autoHideTimer.current);
        autoHideTimer.current = setTimeout(() => setShowBubble(false), 3000);
      }
    };

    // Initial popup after 2-4 seconds on page load
    const initialTimer = setTimeout(
      showRandomGreeting,
      2000 + Math.random() * 2000,
    );

    // Random intervals of 12-20 seconds
    const interval = setInterval(
      () => {
        if (Math.random() > 0.4) {
          showRandomGreeting();
        }
      },
      12000 + Math.random() * 8000,
    );

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      if (autoHideTimer.current) clearTimeout(autoHideTimer.current);
    };
  }, [isHovered, workflowState, getRandomIdleChatter]);

  const handleHoverStart = () => {
    setIsHovered(true);
    setShowBubble(true);
    playHover();
    // On hover, show state-appropriate greeting or idle chatter
    setGreeting(
      workflowState === "idle"
        ? getRandomIdleChatter()
        : getStateGreeting(workflowState),
    );
    // Clear auto-hide timer on hover
    if (autoHideTimer.current) clearTimeout(autoHideTimer.current);
  };

  const handleHoverEnd = () => {
    setIsHovered(false);
    setShowBubble(false);
  };

  return (
    <motion.div
      layoutId={layoutId}
      layout
      className={`relative cursor-pointer ${className}`}
      style={{ width: 140, height: 141 }}
      transition={{
        layout: { type: "spring", stiffness: 100, damping: 20, duration: 0.8 },
      }}
      whileHover={{ scale: 1.05 }}
      onHoverStart={handleHoverStart}
      onHoverEnd={handleHoverEnd}
      onLayoutAnimationStart={onLayoutAnimationStart}
      onLayoutAnimationComplete={onLayoutAnimationComplete}
    >
      {/* Chibi Speech Bubble */}
      <AnimatePresence mode="wait">
        {shouldShowBubble && (
          <motion.div
            key={displayMessage}
            initial={{ opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -5, scale: 0.95 }}
            transition={{
              type: "spring",
              stiffness: 300,
              damping: 25,
              opacity: { duration: 0.15 },
            }}
            className="absolute left-1/2 -translate-x-1/2 z-10"
            style={{ top: -48 - bubbleOffsetTop }}
          >
            <div className="relative bg-white/95 backdrop-blur-sm px-3 py-1.5 rounded-xl shadow-lg border border-white/20 whitespace-nowrap">
              <span className="text-sm font-medium text-gray-800">
                {displayMessage}
              </span>
              {/* Speech bubble tail */}
              <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-white/95 rotate-45 border-r border-b border-white/20" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div
        style={{ translateY: 50 }}
        animate={{
          // Skip floating animation if user prefers reduced motion or basic mode
          y: prefersReducedMotion || isBasicMode ? 0 : isHovered ? 0 : [0, -6, 0],
        }}
        transition={{
          duration: prefersReducedMotion || isBasicMode ? 0 : 3,
          repeat: prefersReducedMotion || isBasicMode || isHovered ? 0 : Infinity,
          ease: "easeInOut",
        }}
      >
        {/* SVG Layer */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative w-[91.676px] h-[109.463px] rotate-[180deg] scale-y-[-100%]">
            <div className="relative size-full">
              <div className="absolute inset-[-12.01%_-22.14%_-25.07%_-22.45%]">
                <svg
                  className="block size-full"
                  fill="none"
                  preserveAspectRatio="none"
                  viewBox="0 0 133 151"
                >
                  <g filter="url(#filter0_dd_logo)">
                    <mask
                      fill="black"
                      height="123"
                      id="path-1-outside-logo"
                      maskUnits="userSpaceOnUse"
                      width="105"
                      x="13.5834"
                      y="6.14957"
                    >
                      <rect
                        fill="white"
                        height="123"
                        width="105"
                        x="13.5834"
                        y="6.14957"
                      />
                      <path
                        clipRule="evenodd"
                        d={svgPaths.logoMain}
                        fillRule="evenodd"
                      />
                    </mask>
                    <path
                      clipRule="evenodd"
                      d={svgPaths.logoMain}
                      fill="white"
                      fillRule="evenodd"
                    />
                    <path
                      clipRule="evenodd"
                      d={svgPaths.logoMain}
                      fillRule="evenodd"
                      mask="url(#path-1-outside-logo)"
                      stroke="white"
                      strokeWidth="12"
                    />
                  </g>
                  <defs>
                    <filter
                      colorInterpolationFilters="sRGB"
                      filterUnits="userSpaceOnUse"
                      height="150.059"
                      id="filter0_dd_logo"
                      width="132.554"
                      x="0"
                      y="0"
                    >
                      <feFlood floodOpacity="0" result="BackgroundImageFix" />
                      <feColorMatrix
                        in="SourceAlpha"
                        result="hardAlpha"
                        type="matrix"
                        values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
                      />
                      <feOffset dy="7.14861" />
                      <feGaussianBlur stdDeviation="7.14861" />
                      <feComposite in2="hardAlpha" operator="out" />
                      <feColorMatrix
                        type="matrix"
                        values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.2 0"
                      />
                      <feBlend
                        in2="BackgroundImageFix"
                        mode="normal"
                        result="effect1_dropShadow"
                      />
                      <feColorMatrix
                        in="SourceAlpha"
                        result="hardAlpha"
                        type="matrix"
                        values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
                      />
                      <feOffset dy="3.5743" />
                      <feGaussianBlur stdDeviation="3.5743" />
                      <feComposite in2="hardAlpha" operator="out" />
                      <feColorMatrix
                        type="matrix"
                        values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.16 0"
                      />
                      <feBlend
                        in2="effect1_dropShadow"
                        mode="normal"
                        result="effect2_dropShadow"
                      />
                      <feBlend
                        in="SourceGraphic"
                        in2="effect2_dropShadow"
                        mode="normal"
                        result="shape"
                      />
                    </filter>
                  </defs>
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Image Layer */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative w-[183.293px] h-[141.185px] rotate-[180deg] scale-x-[-100%] scale-y-[-100%]">
            <div className="relative size-full">
              <Image
                alt=""
                className="absolute inset-0 max-w-none object-cover pointer-events-none size-full"
                src="/assets/logo-overlay.png"
                fill
                sizes="183px"
                priority
              />
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default AnimatedLogo;
