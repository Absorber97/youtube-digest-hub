"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { SOUND_CONFIG } from "@/lib/sounds/soundConfig";

export function useSoundPreloader() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);

  // Only preload the intro sound on mount (critical path)
  // Other sounds are loaded lazily by use-sound library when first needed
  useEffect(() => {
    // Only preload intro sound - it's the only one needed immediately on page load
    fetch(SOUND_CONFIG.intro.src)
      .then((res) => res.blob())
      .then(() => {
        setIsLoaded(true);
      })
      .catch(() => {
        // Still mark as loaded even on error - don't block UI
        setIsLoaded(true);
      });
  }, []);

  // Unlock Web Audio API (must be called from user gesture)
  const unlockAudio = useCallback(() => {
    if (isUnlocked) return;

    // Create AudioContext on user gesture
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (AudioContextClass) {
      audioContextRef.current = new AudioContextClass();

      // Play silent buffer to unlock
      const buffer = audioContextRef.current.createBuffer(1, 1, 22050);
      const source = audioContextRef.current.createBufferSource();
      source.buffer = buffer;
      source.connect(audioContextRef.current.destination);
      source.start(0);

      setIsUnlocked(true);
    }
  }, [isUnlocked]);

  return { isLoaded, isUnlocked, unlockAudio };
}
