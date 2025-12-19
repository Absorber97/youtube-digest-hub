"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

const INSTALL_DISMISSED_KEY = "pwa-install-dismissed";

function getIsStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true
  );
}

function subscribeStandalone(callback: () => void) {
  const mql = window.matchMedia("(display-mode: standalone)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getIsDismissed() {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(INSTALL_DISMISSED_KEY) === "true";
}

export function useInstallPrompt() {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalledState, setIsInstalledState] = useState(false);

  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getIsStandalone,
    () => false,
  );

  const [isDismissed, setIsDismissed] = useState(() => getIsDismissed());

  const isInstalled = isStandalone || isInstalledState;

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalledState(true);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!installPrompt) return false;

    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;

    if (outcome === "accepted") {
      setIsInstalledState(true);
    }

    setInstallPrompt(null);
    return outcome === "accepted";
  }, [installPrompt]);

  const dismiss = useCallback(() => {
    localStorage.setItem(INSTALL_DISMISSED_KEY, "true");
    setIsDismissed(true);
  }, []);

  const resetDismissed = useCallback(() => {
    localStorage.removeItem(INSTALL_DISMISSED_KEY);
    setIsDismissed(false);
  }, []);

  return {
    canInstall: !!installPrompt && !isInstalled && !isDismissed,
    isInstalled,
    isDismissed,
    promptInstall,
    dismiss,
    resetDismissed,
  };
}
