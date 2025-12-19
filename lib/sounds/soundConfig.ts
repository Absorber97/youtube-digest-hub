export const SOUND_CONFIG = {
  success: {
    src: "/sounds/validate.mp3", // Gentle chime instead of celebration
    volume: 0.3,
    duration: 200,
  },
  error: {
    src: "/sounds/error.mp3",
    volume: 0.12, // Reduced volume for less harsh sound
    duration: 150,
  },
  processStart: {
    src: "/sounds/process-start.mp3",
    volume: 0.2,
    duration: 200,
  },
  stepTick: {
    src: "/sounds/click.mp3", // Subtle click for major step completions
    volume: 0.12,
    duration: 50,
  },
  click: {
    src: "/sounds/click.mp3",
    volume: 0.15,
    duration: 50,
  },
  validate: {
    src: "/sounds/validate.mp3",
    volume: 0.2,
    duration: 150,
  },
  modalOpen: {
    src: "/sounds/modal-open.mp3",
    volume: 0.15,
    duration: 100,
  },
  modalClose: {
    src: "/sounds/modal-close.mp3",
    volume: 0.15,
    duration: 100,
  },
  copy: {
    src: "/sounds/validate.mp3",
    volume: 0.18,
    duration: 120,
  },
  hover: {
    src: "/sounds/click.mp3",
    volume: 0.08,
    duration: 30,
  },
  intro: {
    src: "/sounds/intro.mp3",
    volume: 0.2,
    duration: 1000,
  },
} as const;

export type SoundName = keyof typeof SOUND_CONFIG;

export const STORAGE_KEY = "craftie_sound_enabled";
