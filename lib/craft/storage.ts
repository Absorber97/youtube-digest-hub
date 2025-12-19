/**
 * Craft Settings Storage
 * localStorage helpers for Craft Connect URL and cached documents
 */

import type { CraftDocument } from "./documents-api";

const STORAGE_KEY = "craftie_craft_settings";

export interface CraftSettings {
  connectionUrl: string;
  cachedDocuments: CraftDocument[];
  selectedDocumentId: string | null;
  lastFetchedAt: number | null;
}

const DEFAULT_SETTINGS: CraftSettings = {
  connectionUrl: "",
  cachedDocuments: [],
  selectedDocumentId: null,
  lastFetchedAt: null,
};

/**
 * Get Craft settings from localStorage
 */
export function getCraftSettings(): CraftSettings {
  if (typeof window === "undefined") {
    return DEFAULT_SETTINGS;
  }

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return DEFAULT_SETTINGS;

    const parsed = JSON.parse(stored);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/**
 * Save Craft settings to localStorage
 */
export function saveCraftSettings(settings: Partial<CraftSettings>): void {
  if (typeof window === "undefined") return;

  const current = getCraftSettings();
  const updated = { ...current, ...settings };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
}

/**
 * Update cached documents and timestamp
 */
export function updateCachedDocuments(documents: CraftDocument[]): void {
  saveCraftSettings({
    cachedDocuments: documents,
    lastFetchedAt: Date.now(),
  });
}

/**
 * Set the selected document ID
 */
export function setSelectedDocument(documentId: string): void {
  saveCraftSettings({ selectedDocumentId: documentId });
}

/**
 * Clear all Craft settings
 */
export function clearCraftSettings(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Check if cached documents are stale (older than 5 minutes)
 */
export function isCacheStale(): boolean {
  const settings = getCraftSettings();
  if (!settings.lastFetchedAt) return true;

  const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
  return Date.now() - settings.lastFetchedAt > CACHE_TTL;
}

/**
 * Get the current connection URL
 */
export function getConnectionUrl(): string {
  return getCraftSettings().connectionUrl;
}

/**
 * Check if Craft is configured (has a connection URL)
 */
export function isCraftConfigured(): boolean {
  const settings = getCraftSettings();
  return !!settings.connectionUrl;
}
