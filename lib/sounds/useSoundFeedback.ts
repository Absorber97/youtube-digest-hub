"use client";

import { useCallback, useSyncExternalStore, useEffect } from "react";
import useSound from "use-sound";
import { Howl, Howler } from "howler";
import { SOUND_CONFIG, STORAGE_KEY } from "./soundConfig";
import { useVisualModeOptional } from "@/lib/visual-mode";

function getSoundEnabled() {
  if (typeof window === "undefined") return false;
  const stored = localStorage.getItem(STORAGE_KEY);
  // Default to true if not explicitly set to false
  return stored !== "false";
}

function subscribeSoundEnabled(callback: () => void) {
  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", handleStorage);
  return () => window.removeEventListener("storage", handleStorage);
}

export function useSoundEnabled() {
  const enabled = useSyncExternalStore(
    subscribeSoundEnabled,
    getSoundEnabled,
    () => false,
  );

  const toggle = useCallback((value: boolean) => {
    localStorage.setItem(STORAGE_KEY, String(value));
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
  }, []);

  return { enabled, toggle };
}

/**
 * Singleton Howl instance for intro sound
 * Lives outside React lifecycle to survive component unmounts
 * CRITICAL: Initialized at module load for fastest preload
 */
let introHowlSingleton: Howl | null = null;
let introHowlLoaded = false;
let introHowlLoadPromise: Promise<void> | null = null;

function getIntroHowl(): Howl {
  if (!introHowlSingleton) {
    console.log("[IntroHowl] Creating singleton Howl instance...");
    introHowlSingleton = new Howl({
      src: [SOUND_CONFIG.intro.src],
      volume: SOUND_CONFIG.intro.volume,
      preload: true,
      html5: false, // Use Web Audio API for better control
      onload: () => {
        introHowlLoaded = true;
        console.log("[IntroHowl] Sound LOADED successfully");
      },
      onloaderror: (_id, error) => {
        console.error("[IntroHowl] Failed to load:", error);
      },
      onplayerror: (_id, error) => {
        console.error("[IntroHowl] Play error:", error);
        // Try to unlock and play again
        introHowlSingleton?.once("unlock", () => {
          console.log("[IntroHowl] Unlocked, retrying play...");
          introHowlSingleton?.play();
        });
      },
      onplay: (id) => {
        console.log("[IntroHowl] PLAYING started, id:", id);
      },
      onend: (id) => {
        console.log("[IntroHowl] ENDED naturally, id:", id);
      },
      onstop: (id) => {
        console.log("[IntroHowl] STOPPED (interrupted), id:", id);
      },
      onpause: (id) => {
        console.log("[IntroHowl] PAUSED, id:", id);
      },
    });

    // Create a promise that resolves when loaded
    introHowlLoadPromise = new Promise((resolve) => {
      if (introHowlLoaded) {
        resolve();
      } else {
        introHowlSingleton!.once("load", () => resolve());
        // Also resolve on error to not block forever
        introHowlSingleton!.once("loaderror", () => resolve());
      }
    });
  }
  return introHowlSingleton;
}

// CRITICAL: Initialize immediately on module load (not in useEffect)
// This ensures sound starts loading as soon as JS is parsed
if (typeof window !== "undefined") {
  getIntroHowl();
  console.log("[IntroHowl] Module-level initialization triggered");
}

/**
 * Dedicated hook for intro sound with guaranteed preloading
 * Uses singleton Howl instance that survives component unmounts
 */
export function useIntroSound() {
  // Initialize singleton on first render
  useEffect(() => {
    getIntroHowl();
  }, []);

  const playIntro = useCallback(() => {
    const howl = getIntroHowl();
    console.log(
      "[useIntroSound] playIntro called, loaded:",
      introHowlLoaded,
      "playing:",
      howl.playing(),
    );

    // Resume Howler's AudioContext if suspended (Chrome autoplay policy)
    const ctx = Howler.ctx;
    if (ctx && ctx.state === "suspended") {
      console.log("[useIntroSound] AudioContext suspended, resuming...");
      ctx.resume().then(() => {
        console.log("[useIntroSound] AudioContext resumed, now playing");
        howl.play();
      });
    } else {
      console.log("[useIntroSound] AudioContext state:", ctx?.state);
      howl.play();
      console.log("[useIntroSound] play() called");
    }
  }, []);

  return { playIntro, isLoaded: introHowlLoaded };
}

export function useSoundFeedback() {
  const { enabled } = useSoundEnabled();
  const visualMode = useVisualModeOptional();
  
  // Disable sounds in basic mode
  const effectiveEnabled = enabled && !(visualMode?.isBasicMode ?? false);

  const [playSuccess] = useSound(SOUND_CONFIG.success.src, {
    volume: SOUND_CONFIG.success.volume,
    soundEnabled: effectiveEnabled,
  });

  const [playError] = useSound(SOUND_CONFIG.error.src, {
    volume: SOUND_CONFIG.error.volume,
    soundEnabled: effectiveEnabled,
  });

  const [playProcessStart] = useSound(SOUND_CONFIG.processStart.src, {
    volume: SOUND_CONFIG.processStart.volume,
    soundEnabled: effectiveEnabled,
  });

  const [playStepTick] = useSound(SOUND_CONFIG.stepTick.src, {
    volume: SOUND_CONFIG.stepTick.volume,
    soundEnabled: effectiveEnabled,
  });

  const [playClick] = useSound(SOUND_CONFIG.click.src, {
    volume: SOUND_CONFIG.click.volume,
    soundEnabled: effectiveEnabled,
  });

  const [playValidate] = useSound(SOUND_CONFIG.validate.src, {
    volume: SOUND_CONFIG.validate.volume,
    soundEnabled: effectiveEnabled,
  });

  const [playModalOpen] = useSound(SOUND_CONFIG.modalOpen.src, {
    volume: SOUND_CONFIG.modalOpen.volume,
    soundEnabled: effectiveEnabled,
  });

  const [playModalClose] = useSound(SOUND_CONFIG.modalClose.src, {
    volume: SOUND_CONFIG.modalClose.volume,
    soundEnabled: effectiveEnabled,
  });

  const [playCopy] = useSound(SOUND_CONFIG.copy.src, {
    volume: SOUND_CONFIG.copy.volume,
    soundEnabled: effectiveEnabled,
  });

  const [playHover] = useSound(SOUND_CONFIG.hover.src, {
    volume: SOUND_CONFIG.hover.volume,
    soundEnabled: effectiveEnabled,
  });

  const [playIntro] = useSound(SOUND_CONFIG.intro.src, {
    volume: SOUND_CONFIG.intro.volume,
    soundEnabled: effectiveEnabled,
  });

  // Intro sound that always plays (bypasses soundEnabled check for reliability)
  // Used specifically for IntroScreen click where user gesture unlocks audio
  // IMPORTANT: preload=true ensures audio is loaded before user clicks,
  // preventing browser's "user gesture budget" from expiring during fetch
  const [playIntroForced, { sound: introForcedSound }] = useSound(
    SOUND_CONFIG.intro.src,
    {
      volume: SOUND_CONFIG.intro.volume,
      soundEnabled: true, // Always enabled - user gesture guarantees playback
      preload: true, // Preload audio file immediately to avoid lazy-load delay
    },
  );

  return {
    playSuccess,
    playError,
    playProcessStart,
    playStepTick,
    playClick,
    playValidate,
    playModalOpen,
    playModalClose,
    playCopy,
    playHover,
    playIntro,
    playIntroForced,
    introForcedSound, // Expose Howl instance for debugging
  };
}
