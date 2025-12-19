"use client";

import { motion, AnimatePresence } from "motion/react";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";

export function InstallBanner() {
  const { canInstall, promptInstall, dismiss } = useInstallPrompt();

  if (!canInstall) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 100 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 100 }}
        className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md rounded-2xl border border-white/10 bg-zinc-900/95 p-4 shadow-xl backdrop-blur-sm"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-pink-500">
            <span className="text-lg">✨</span>
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-white">Install Craftie</h3>
            <p className="mt-0.5 text-sm text-gray-400">
              Add to your home screen for quick access
            </p>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <button
            onClick={dismiss}
            className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium text-gray-400 transition-colors hover:bg-white/5 hover:text-white"
          >
            Not now
          </button>
          <button
            onClick={promptInstall}
            className="flex-1 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-black transition-colors hover:bg-gray-100"
          >
            Install
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
