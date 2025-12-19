"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { motion, useMotionValue, animate } from "motion/react";
import { AnimatedLogo } from "../hero/AnimatedLogo";
import { useIntroSound } from "@/lib/sounds/useSoundFeedback";
import { svgPaths } from "@/lib/logo-paths";
import Image from "next/image";
import { useSoundPreloader } from "@/hooks/useSoundPreloader";

interface IntroScreenProps {
  onComplete: () => void;
}

/**
 * Quirky prompts encouraging users to click Craftie
 */
const INTRO_PROMPTS = [
  // First 5 MUST be clear click prompts
  "Click me! ✨",
  "Tap me! 👆",
  "Click here! 👇",
  "Click! 🚀",
  "Tap! ✨",
  // More click variations
  "Click to start! 🎯",
  "Press me! 💫",
  "Tap to begin! ✨",
  "Click me plz! 🥺",
  "Just click! 👆",
  "Hi! Click! 💜",
  "Poke me! 👆",
  // Playful (after user understands it's clickable)
  "Boop! 👉",
  "Boop boop! 👆",
  "*tap tap* 💜",
  "Pick me! 🙋",
  "Over here! 👋",
  "Henlo! 👀",
  // Quirky
  "*wiggles* 💃",
  "Psst! 🤫",
  "*bounce* ✨",
  "*blink blink* 👀",
  "Heehee~ 🤭",
  // Encouraging
  "Let's go! 🚀",
  "Ready! 💪",
  "C'mon! 🎯",
  "Do it! ⭐",
];

/**
 * Color palette for violet theme - varied intensities for metallic/liquid effect
 * Each color has multiple intensity variants for depth layering
 */
const COLORS: Record<string, string> = {
  // Primary layers - deep violet core
  "primary-intense": "rgba(139, 92, 246, 0.95)", // violet-500 - metallic core
  primary: "rgba(139, 92, 246, 0.85)", // violet-500 - strong
  "primary-soft": "rgba(139, 92, 246, 0.6)", // violet-500 - diffused

  // Secondary layers - lighter violet
  "secondary-intense": "rgba(167, 139, 250, 0.9)", // violet-400 - bright
  secondary: "rgba(167, 139, 250, 0.75)", // violet-400 - medium
  "secondary-soft": "rgba(167, 139, 250, 0.5)", // violet-400 - haze

  // Tertiary layers - pastel violet
  "tertiary-intense": "rgba(196, 181, 253, 0.8)", // violet-300 - glow
  tertiary: "rgba(196, 181, 253, 0.6)", // violet-300 - soft
  "tertiary-soft": "rgba(196, 181, 253, 0.35)", // violet-300 - whisper

  // Accent layers - deep purple for depth
  "accent-intense": "rgba(124, 58, 237, 0.85)", // violet-600 - rich
  accent: "rgba(124, 58, 237, 0.6)", // violet-600 - deep
  "accent-soft": "rgba(124, 58, 237, 0.35)", // violet-600 - shadow

  // Highlight layers - light shimmer
  "highlight-intense": "rgba(221, 214, 254, 0.7)", // violet-200 - shine
  highlight: "rgba(221, 214, 254, 0.45)", // violet-200 - glow
  "highlight-soft": "rgba(221, 214, 254, 0.25)", // violet-200 - mist

  // Expanding circle
  expanding: "rgba(196, 181, 253, 0.8)", // violet-300 - burst
};

/**
 * Blob configuration per breakpoint - creates liquid overlap effect
 * Based on WarpOverlay's 375px iPhone mock pattern
 */
interface BlobConfig {
  size: number;
  blur: number;
  opacity: number;
  top: number;
  left: number;
  color: string;
}

interface BreakpointConfig {
  baseUnit: number;
  blobs: BlobConfig[];
  expandingCircle: { size: number; blur: number };
  backdrop: { blur: number; opacity: number };
}

const BLOB_CONFIG: Record<string, BreakpointConfig> = {
  mobile: {
    baseUnit: 375,
    blobs: [
      // Layer 1: Deep metallic core - reduced blur for mobile GPU performance (max 40px)
      {
        size: 2.2,
        blur: 35,
        opacity: 0.95,
        top: -1.1,
        left: -1.1,
        color: "primary-intense",
      },
      // Layer 2: Primary diffusion - reduced for mobile
      {
        size: 2.0,
        blur: 40,
        opacity: 0.8,
        top: -0.9,
        left: -0.85,
        color: "primary",
      },
      // Layer 3: Secondary glow - reduced for mobile
      {
        size: 1.8,
        blur: 38,
        opacity: 0.85,
        top: 0.55,
        left: -0.35,
        color: "secondary-intense",
      },
      // Layer 4: Secondary diffusion - reduced for mobile
      {
        size: 1.6,
        blur: 40,
        opacity: 0.6,
        top: 0.65,
        left: -0.2,
        color: "secondary-soft",
      },
      // Layer 5: Tertiary shimmer - already below 40px
      {
        size: 1.0,
        blur: 35,
        opacity: 0.75,
        top: 0.15,
        left: 0.35,
        color: "tertiary-intense",
      },
      // Layer 6: Accent shadow - already below 40px
      {
        size: 0.7,
        blur: 30,
        opacity: 0.7,
        top: 0.5,
        left: 0.55,
        color: "accent",
      },
    ],
    expandingCircle: { size: 0.33, blur: 10 },
    backdrop: { blur: 10, opacity: 0.2 },
  },
  tablet: {
    baseUnit: 500,
    blobs: [
      // Layer 1: Metallic core - sharp definition
      {
        size: 2.0,
        blur: 80,
        opacity: 0.92,
        top: -0.85,
        left: -0.85,
        color: "primary-intense",
      },
      // Layer 2: Primary halo
      {
        size: 1.9,
        blur: 110,
        opacity: 0.75,
        top: -0.75,
        left: -0.7,
        color: "primary-soft",
      },
      // Layer 3: Secondary bright spot
      {
        size: 1.7,
        blur: 85,
        opacity: 0.85,
        top: 0.45,
        left: -0.25,
        color: "secondary-intense",
      },
      // Layer 4: Secondary diffusion
      {
        size: 1.5,
        blur: 120,
        opacity: 0.55,
        top: 0.55,
        left: -0.1,
        color: "secondary-soft",
      },
      // Layer 5: Tertiary glow
      {
        size: 1.1,
        blur: 55,
        opacity: 0.7,
        top: 0.12,
        left: 0.32,
        color: "tertiary-intense",
      },
      // Layer 6: Tertiary haze
      {
        size: 0.9,
        blur: 90,
        opacity: 0.45,
        top: 0.2,
        left: 0.42,
        color: "tertiary-soft",
      },
      // Layer 7: Accent depth
      {
        size: 0.6,
        blur: 40,
        opacity: 0.6,
        top: 0.4,
        left: 0.5,
        color: "accent",
      },
    ],
    expandingCircle: { size: 0.3, blur: 15 },
    backdrop: { blur: 16, opacity: 0.22 },
  },
  desktop: {
    baseUnit: 600,
    blobs: [
      // Layer 1: Deep metallic core - sharpest blur for definition
      {
        size: 1.8,
        blur: 90,
        opacity: 0.9,
        top: -0.75,
        left: -0.75,
        color: "primary-intense",
      },
      // Layer 2: Primary glow aura
      {
        size: 1.7,
        blur: 140,
        opacity: 0.65,
        top: -0.65,
        left: -0.6,
        color: "primary-soft",
      },
      // Layer 3: Secondary metallic spot
      {
        size: 1.6,
        blur: 100,
        opacity: 0.82,
        top: 0.35,
        left: -0.18,
        color: "secondary-intense",
      },
      // Layer 4: Secondary haze layer
      {
        size: 1.5,
        blur: 150,
        opacity: 0.5,
        top: 0.45,
        left: -0.05,
        color: "secondary-soft",
      },
      // Layer 5: Tertiary shimmer - metallic highlight
      {
        size: 1.1,
        blur: 60,
        opacity: 0.72,
        top: 0.08,
        left: 0.28,
        color: "tertiary-intense",
      },
      // Layer 6: Tertiary soft glow
      {
        size: 0.9,
        blur: 100,
        opacity: 0.4,
        top: 0.15,
        left: 0.38,
        color: "tertiary-soft",
      },
      // Layer 7: Accent deep shadow
      {
        size: 0.6,
        blur: 45,
        opacity: 0.55,
        top: 0.33,
        left: 0.43,
        color: "accent",
      },
      // Layer 8: Accent soft shadow
      {
        size: 0.5,
        blur: 80,
        opacity: 0.35,
        top: 0.38,
        left: 0.5,
        color: "accent-soft",
      },
      // Layer 9: Highlight shimmer
      {
        size: 0.4,
        blur: 35,
        opacity: 0.55,
        top: 0.58,
        left: 0.68,
        color: "highlight-intense",
      },
      // Layer 10: Highlight mist
      {
        size: 0.35,
        blur: 65,
        opacity: 0.3,
        top: 0.62,
        left: 0.72,
        color: "highlight-soft",
      },
    ],
    expandingCircle: { size: 0.25, blur: 18 },
    backdrop: { blur: 20, opacity: 0.25 },
  },
};

/**
 * Helper to get config based on viewport width
 */
function getConfigForWidth(width: number): BreakpointConfig {
  if (width >= 1024) return BLOB_CONFIG.desktop;
  if (width >= 768) return BLOB_CONFIG.tablet;
  return BLOB_CONFIG.mobile;
}

/**
 * Hook for responsive blob configuration based on viewport width
 * Uses mounted pattern to prevent hydration mismatch
 */
function useResponsiveConfig(): BreakpointConfig {
  const [mounted, setMounted] = useState(false);
  const [config, setConfig] = useState<BreakpointConfig>(BLOB_CONFIG.mobile);

  useEffect(() => {
    // Required for hydration safety - must set mounted state after first render
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);

    setConfig(getConfigForWidth(window.innerWidth));

    const updateConfig = () => setConfig(getConfigForWidth(window.innerWidth));
    window.addEventListener("resize", updateConfig);
    return () => window.removeEventListener("resize", updateConfig);
  }, []);

  // Return mobile on server AND initial client render to prevent hydration mismatch
  return mounted ? config : BLOB_CONFIG.mobile;
}

/**
 * Reduced motion preference hook
 * Uses mounted pattern to prevent hydration mismatch
 */
function usePrefersReducedMotion() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    // Required for hydration safety - initial sync with browser preference
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPrefersReducedMotion(mediaQuery.matches);

    const handler = (e: MediaQueryListEvent) =>
      setPrefersReducedMotion(e.matches);
    mediaQuery.addEventListener("change", handler);
    return () => mediaQuery.removeEventListener("change", handler);
  }, []);

  return prefersReducedMotion;
}

/**
 * GradientOverlay - Multi-layer liquid gradient effect
 *
 * Creates the "liquid/metallic" look through:
 * - 4-5 overlapping layers with graduated opacities
 * - Heavy blur (40-120px) that softens edges
 * - Intentional overlap zones where colors blend
 * - Staggered animation delays for unified motion
 */
function GradientOverlay({ isExiting }: { isExiting: boolean }) {
  const breathe = useMotionValue(1); // Start at 1 instead of 0
  const config = useResponsiveConfig();
  const prefersReducedMotion = usePrefersReducedMotion();
  const baseUnit = config.baseUnit;

  // Breathing animation - same as WarpOverlay reference
  useEffect(() => {
    let loopAnimation: ReturnType<typeof animate> | null = null;

    async function startBreathing() {
      // Phase 1: Initial reveal (0 → 1) - only if not already at 1
      await animate(breathe, 1, {
        duration: prefersReducedMotion ? 0.1 : 0.5,
        delay: prefersReducedMotion ? 0 : 0.35,
        ease: [0, 0.55, 0.45, 1],
      });

      if (prefersReducedMotion) return;

      // Phase 2: Continuous breathing loop (1 → 0.7 → 1) - matches WarpOverlay
      loopAnimation = animate(breathe, [null, 0.7, 1], {
        duration: 15,
        repeat: Infinity,
        repeatType: "loop",
        ease: "easeInOut",
      });
    }

    startBreathing();
    return () => loopAnimation?.stop();
  }, [breathe, prefersReducedMotion]);

  const enterDuration = prefersReducedMotion ? 0.1 : 0.75;
  const exitDuration = prefersReducedMotion ? 0.1 : 0.5;

  return (
    <div
      className="absolute inset-0 overflow-hidden pointer-events-none"
      style={{ zIndex: 1001 }}
      aria-hidden="true"
    >
      {/* Expanding circle burst from bottom center */}
      <motion.div
        className="absolute rounded-full will-change-transform"
        initial={{
          scale: 0,
          opacity: 1,
          backgroundColor: COLORS.expanding,
        }}
        animate={
          isExiting
            ? { scale: 0, opacity: 0, backgroundColor: COLORS.expanding }
            : { scale: 10, opacity: 0.2, backgroundColor: COLORS.primary }
        }
        transition={{
          duration: isExiting ? exitDuration : enterDuration,
          ease: [0.4, 0, 0.2, 1],
          opacity: {
            duration: isExiting ? exitDuration * 0.8 : enterDuration,
            ease: "easeInOut",
          },
        }}
        style={{
          left: "50%",
          top: "100%",
          transform: "translateX(-50%)",
          width: baseUnit * config.expandingCircle.size,
          height: baseUnit * config.expandingCircle.size,
          transformOrigin: "center bottom",
          filter: `blur(${config.expandingCircle.blur}px)`,
        }}
      />

      {/* Multiple gradient blobs - creates liquid overlap effect */}
      {config.blobs.map((blob, i) => (
        <motion.div
          key={`blob-${i}`}
          className="absolute rounded-full"
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{
            opacity: isExiting ? 0 : blob.opacity,
            scale: isExiting ? 0.3 : 1,
          }}
          transition={{
            duration: isExiting ? exitDuration : enterDuration,
            ease: [0.4, 0, 0.2, 1],
            delay: isExiting ? i * 0.02 : i * 0.05, // Staggered collapse on exit
          }}
          style={{
            scale: isExiting ? undefined : breathe, // Only use breathe when not exiting
            width: baseUnit * blob.size,
            height: baseUnit * blob.size,
            top: `${blob.top * 100}%`,
            left: `${blob.left * 100}%`,
            background: COLORS[blob.color],
            filter: `blur(${blob.blur}px)`,
            // Strategic will-change: only hint during active exit animations
            willChange: isExiting ? "transform, opacity" : "auto",
          }}
        />
      ))}
    </div>
  );
}

export function IntroScreen({ onComplete }: IntroScreenProps) {
  const { playIntro } = useIntroSound();
  const { unlockAudio } = useSoundPreloader();
  const [isExiting, setIsExiting] = useState(false);
  const [currentPrompt, setCurrentPrompt] = useState(INTRO_PROMPTS[0]);
  const [showPrompt, setShowPrompt] = useState(false);
  const config = useResponsiveConfig();
  const promptIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Show random prompts encouraging user to click - quick and frequent
  useEffect(() => {
    if (isExiting) {
      if (promptIntervalRef.current) {
        clearInterval(promptIntervalRef.current);
      }
      return;
    }

    // Show first prompt after logo animates in
    const initialTimeout = setTimeout(() => {
      setCurrentPrompt(
        INTRO_PROMPTS[Math.floor(Math.random() * INTRO_PROMPTS.length)],
      );
      setShowPrompt(true);
    }, 500);

    // Rotate prompts every 2.5-3.5 seconds
    promptIntervalRef.current = setInterval(
      () => {
        setShowPrompt(false);
        setTimeout(() => {
          setCurrentPrompt(
            INTRO_PROMPTS[Math.floor(Math.random() * INTRO_PROMPTS.length)],
          );
          setShowPrompt(true);
        }, 150);
      },
      2500 + Math.random() * 1000,
    );

    return () => {
      clearTimeout(initialTimeout);
      if (promptIntervalRef.current) {
        clearInterval(promptIntervalRef.current);
      }
    };
  }, [isExiting]);

  const handleClick = useCallback(() => {
    if (isExiting) return;

    console.log("[IntroScreen] handleClick - Click detected");

    // Unlock Web Audio API first (requires user gesture)
    unlockAudio();
    console.log("[IntroScreen] unlockAudio() called");

    // Play intro sound using dedicated Howler hook
    console.log("[IntroScreen] Calling playIntro from useIntroSound...");
    playIntro();

    // Use requestAnimationFrame to delay state changes
    requestAnimationFrame(() => {
      console.log("[IntroScreen] Starting exit animation (after rAF)");
      setIsExiting(true);
      setShowPrompt(false);

      // Call onComplete immediately - triggers HeroSection to show its layoutId elements
      // AnimatePresence handles the exit animation timing
      console.log(
        "[IntroScreen] Calling onComplete immediately for layoutId handoff",
      );
      onComplete();
    });
  }, [playIntro, unlockAudio, onComplete, isExiting]);

  // Debug render
  console.log(
    "[IntroScreen] Render - isExiting:",
    isExiting,
    "| Logo/Title rendered:",
    !isExiting,
  );

  return (
    <motion.div
      className="fixed inset-0 z-50 overflow-hidden pointer-events-auto"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5, ease: "easeInOut" }}
    >
      {/* Backdrop blur layer - see through to app */}
      <motion.div
        className="absolute inset-0"
        style={{
          background: `rgba(139, 92, 246, ${config.backdrop.opacity})`,
          backdropFilter: `blur(${config.backdrop.blur}px)`,
          WebkitBackdropFilter: `blur(${config.backdrop.blur}px)`,
          zIndex: 1000,
        }}
        animate={isExiting ? { opacity: 0 } : { opacity: 1 }}
        transition={{ duration: 0.4, ease: "easeInOut" }}
      />

      {/* Gradient Overlay (WarpOverlay-style blobs) */}
      <GradientOverlay isExiting={isExiting} />

      {/* Content - Centered on top */}
      <div
        className="relative h-full flex flex-col items-center justify-center gap-4"
        style={{ zIndex: 1002 }}
      >
        {/* Clickable Logo - ALWAYS MOUNTED for layoutId handoff */}
        <div
          onClick={handleClick}
          className="relative cursor-pointer pointer-events-auto"
        >
          <AnimatedLogo
            layoutId="craftie-logo"
            workflowState="idle"
            className="scale-150 md:scale-[2]"
            forceBubbleMessage={showPrompt ? currentPrompt : undefined}
            bubbleOffsetTop={20}
            onLayoutAnimationStart={() =>
              console.log("[IntroScreen] Logo layout animation START")
            }
            onLayoutAnimationComplete={() =>
              console.log("[IntroScreen] Logo layout animation COMPLETE")
            }
          />
        </div>

        {/* Title - ALWAYS MOUNTED for layoutId handoff */}
        <motion.h1
          layoutId="craftie-title"
          className="text-5xl md:text-7xl font-bold text-white tracking-tight mt-4"
          style={{
            textShadow:
              "0px 7.74px 15.48px rgba(0,0,0,0.2), 0px 3.096px 6.192px rgba(0,0,0,0.16)",
          }}
          transition={{
            layout: {
              type: "spring",
              stiffness: 100,
              damping: 20,
              duration: 0.8,
            },
          }}
          onLayoutAnimationStart={() =>
            console.log("[IntroScreen] Title layout animation START")
          }
          onLayoutAnimationComplete={() =>
            console.log("[IntroScreen] Title layout animation COMPLETE")
          }
        >
          Craftie
        </motion.h1>

        {/* Tagline */}
        <motion.div
          className="text-white/70 text-lg md:text-xl text-center px-4 flex items-center justify-center gap-2"
          initial={{ opacity: 0, y: 10 }}
          animate={isExiting ? { opacity: 0, y: -10 } : { opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.4 }}
        >
          <span>YouTube</span>
          {/* YouTube icon - ALWAYS MOUNTED for layoutId handoff */}
          <motion.div
            layoutId="youtube-icon"
            className="inline-flex items-center"
            transition={{
              layout: {
                type: "spring",
                stiffness: 100,
                damping: 20,
                duration: 0.8,
              },
            }}
          >
            <svg
              className="w-6 h-4 md:w-7 md:h-5"
              fill="none"
              preserveAspectRatio="none"
              viewBox="0 0 29 20"
            >
              <path d={svgPaths.youtubeBackground} fill="#FF0000" />
              <path d={svgPaths.youtubePlay} fill="white" />
            </svg>
          </motion.div>
          <span>→ Superpower Craft Notes</span>
          {/* Craft icon - ALWAYS MOUNTED for layoutId handoff */}
          <motion.div
            layoutId="craft-icon"
            className="inline-flex items-center"
            transition={{
              layout: {
                type: "spring",
                stiffness: 100,
                damping: 20,
                duration: 0.8,
              },
            }}
          >
            <Image
              src="/assets/craft-icon.png"
              alt="Craft"
              width={24}
              height={24}
              className="w-5 h-5 md:w-6 md:h-6 object-contain"
            />
          </motion.div>
        </motion.div>
      </div>
    </motion.div>
  );
}
