"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { motion } from "motion/react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { HugeiconsIcon } from "@hugeicons/react";
import { Folder01Icon, RefreshIcon, AlertCircleIcon, Settings01Icon } from "@hugeicons-pro/core-solid-rounded";
import { listDocuments, type CraftDocument } from "@/lib/craft/documents-api";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";

interface CraftDocumentSelectProps {
  connectionUrl: string;
  documents: CraftDocument[];
  selectedDocumentId: string | null;
  onDocumentsLoaded: (documents: CraftDocument[]) => void;
  onDocumentSelect: (documentId: string) => void;
  onOpenSettings: () => void;
  disabled?: boolean;
}

export function CraftDocumentSelect({
  connectionUrl,
  documents,
  selectedDocumentId,
  onDocumentsLoaded,
  onDocumentSelect,
  onOpenSettings,
  disabled = false,
}: CraftDocumentSelectProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { playHover } = useSoundFeedback();
  
  // Track the URL we've fetched for to prevent infinite loops
  // and allow re-fetch when URL changes
  const fetchedUrlRef = useRef<string | null>(null);

  const fetchDocuments = useCallback(async (autoSelect = true) => {
    if (!connectionUrl) {
      console.log("[CraftDocumentSelect] No connection URL, skipping fetch");
      return;
    }

    console.log("[CraftDocumentSelect] Fetching documents from:", connectionUrl);
    setIsLoading(true);
    setError(null);

    try {
      const docs = await listDocuments(connectionUrl);
      console.log(`[CraftDocumentSelect] Loaded ${docs.length} documents:`, docs.map(d => d.title));
      onDocumentsLoaded(docs);
      fetchedUrlRef.current = connectionUrl;

      // Auto-select first document if none selected and autoSelect is true
      if (autoSelect && docs.length > 0 && !selectedDocumentId) {
        console.log("[CraftDocumentSelect] Auto-selecting document:", docs[0].id, docs[0].title);
        onDocumentSelect(docs[0].id);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to load documents";
      console.error("[CraftDocumentSelect] Error:", errorMessage);
      setError(errorMessage);
      fetchedUrlRef.current = connectionUrl; // Mark as fetched even on error to prevent retry loop
    } finally {
      setIsLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionUrl]); // Only depend on connectionUrl to prevent infinite loops

  // Fetch documents on mount or when URL changes
  useEffect(() => {
    // Only fetch if:
    // 1. We have a URL
    // 2. We haven't fetched this URL yet (or URL changed)
    // 3. We don't have documents
    const shouldFetch = connectionUrl && 
                        fetchedUrlRef.current !== connectionUrl && 
                        documents.length === 0;
    
    if (shouldFetch) {
      console.log("[CraftDocumentSelect] useEffect triggering fetch, URL:", connectionUrl);
      fetchDocuments(true);
    }
  }, [connectionUrl, documents.length, fetchDocuments]);
  
  // Manual refresh handler
  const handleRefresh = useCallback(() => {
    console.log("[CraftDocumentSelect] Manual refresh triggered");
    fetchedUrlRef.current = null; // Reset to allow re-fetch
    fetchDocuments(false); // Don't auto-select on manual refresh
  }, [fetchDocuments]);

  // Not configured state
  if (!connectionUrl) {
    return (
      <div className="space-y-2">
        <label className="text-sm font-medium text-white/80 flex items-center gap-2">
          <HugeiconsIcon icon={Folder01Icon} className="w-4 h-4 text-primary" />
          Save to document
        </label>
        <Button
          variant="outline"
          className="w-full h-11 justify-start rounded-full font-normal bg-white/5 border-amber-500/50 hover:bg-white/10 text-amber-400"
          onClick={onOpenSettings}
        >
          <HugeiconsIcon icon={Settings01Icon} className="w-4 h-4 mr-2" />
          Configure Craft Connection
        </Button>
      </div>
    );
  }

  // Loading state
  if (isLoading) {
    return (
      <div className="space-y-2">
        <label className="text-sm font-medium text-white/80 flex items-center gap-2">
          <HugeiconsIcon icon={Folder01Icon} className="w-4 h-4 text-primary" />
          Save to document
        </label>
        <Skeleton className="h-11 w-full rounded-full bg-white/10" />
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="space-y-2">
        <label className="text-sm font-medium text-white/80 flex items-center gap-2">
          <HugeiconsIcon icon={Folder01Icon} className="w-4 h-4 text-primary" />
          Save to document
        </label>
        <div className="flex gap-2">
          <div className="flex-1 h-11 px-4 flex items-center gap-2 rounded-full bg-destructive/10 border border-destructive/30 text-destructive text-sm">
            <HugeiconsIcon icon={AlertCircleIcon} className="w-4 h-4 flex-shrink-0" />
            <span className="truncate">{error}</span>
          </div>
          <Button
            variant="outline"
            size="icon"
            className="h-11 w-11 rounded-full bg-white/5 border-white/20 hover:bg-white/10"
            onClick={handleRefresh}
          >
            <HugeiconsIcon icon={RefreshIcon} className="w-4 h-4" />
          </Button>
        </div>
      </div>
    );
  }

  // No documents state
  if (documents.length === 0) {
    return (
      <div className="space-y-2">
        <label className="text-sm font-medium text-white/80 flex items-center gap-2">
          <HugeiconsIcon icon={Folder01Icon} className="w-4 h-4 text-primary" />
          Save to document
        </label>
        <div className="flex gap-2">
          <div className="flex-1 h-11 px-4 flex items-center gap-2 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-sm">
            <HugeiconsIcon icon={AlertCircleIcon} className="w-4 h-4 flex-shrink-0" />
            <span>No documents found. Add documents to your Craft API.</span>
          </div>
          <Button
            variant="outline"
            size="icon"
            className="h-11 w-11 rounded-full bg-white/5 border-white/20 hover:bg-white/10"
            onClick={handleRefresh}
          >
            <HugeiconsIcon icon={RefreshIcon} className="w-4 h-4" />
          </Button>
        </div>
      </div>
    );
  }

  const selectedDoc = documents.find((d) => d.id === selectedDocumentId);

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-white/80 flex items-center gap-2">
        <HugeiconsIcon icon={Folder01Icon} className="w-4 h-4 text-primary" />
        Save to document
      </label>
      <div className="flex items-center gap-2">
        <Select
          value={selectedDocumentId || undefined}
          onValueChange={(value) => {
            if (value) onDocumentSelect(value);
          }}
          disabled={disabled}
        >
          <SelectTrigger
            className="h-11 flex-1 rounded-full font-normal bg-white/5 border-white/20 hover:bg-white/10"
            onMouseEnter={() => !disabled && playHover()}
          >
            <SelectValue>
              {selectedDoc?.title || "Select a document..."}
            </SelectValue>
          </SelectTrigger>
          <SelectContent className="rounded-xl">
            {documents.map((doc) => (
              <SelectItem
                key={doc.id}
                value={doc.id}
                className="rounded-lg py-2"
              >
                {doc.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <motion.div
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          <Button
            variant="outline"
            size="icon"
            className="h-11 w-11 rounded-full bg-white/5 border-white/20 hover:bg-white/10"
            onClick={handleRefresh}
            disabled={isLoading}
            title="Refresh documents"
          >
            <HugeiconsIcon
              icon={RefreshIcon}
              className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`}
            />
          </Button>
        </motion.div>
      </div>
    </div>
  );
}

export default CraftDocumentSelect;
