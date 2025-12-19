export type VisualMode = "pro" | "basic";

export interface VisualModeFeatures {
  introVideos: boolean;
  soundEnabled: boolean;
  avatarAnimation: boolean;
  motionAnimations: boolean;
}

export interface VisualModeContextValue {
  mode: VisualMode;
  setMode: (mode: VisualMode) => void;
  isProMode: boolean;
  isBasicMode: boolean;
  features: VisualModeFeatures;
}

export const VISUAL_MODE_FEATURES: Record<VisualMode, VisualModeFeatures> = {
  pro: {
    introVideos: true,
    soundEnabled: true,
    avatarAnimation: true,
    motionAnimations: true,
  },
  basic: {
    introVideos: false,
    soundEnabled: false,
    avatarAnimation: false,
    motionAnimations: false,
  },
};
