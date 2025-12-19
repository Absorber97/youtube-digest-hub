export type StepStatus = "pending" | "active" | "done" | "error";

export interface ProcessStep {
  id: string;
  label: string;
  status: StepStatus;
  time?: number;
  error?: string;
  isSubstep?: boolean;
  parentId?: string;
}

export interface BuildStepsOptions {
  metadataOnly: boolean;
  aiEnabled: boolean;
  needsTranslation: boolean;
  outputLanguageName?: string;
  actionItemsEnabled?: boolean;
}

export function buildSteps(options: BuildStepsOptions): ProcessStep[] {
  const steps: ProcessStep[] = [];

  if (options.metadataOnly) {
    // Scenario A: Metadata only (unsupported language)
    steps.push({
      id: "fetch-metadata",
      label: "Fetching video info",
      status: "pending",
    });
    steps.push({
      id: "craft",
      label: "Creating Craft note",
      status: "pending",
    });
  } else {
    // Scenarios B, C, D: Full processing with hierarchical steps

    // FETCH GROUP
    steps.push({
      id: "fetch",
      label: "Fetching video data",
      status: "pending",
    });
    steps.push({
      id: "video-info",
      label: "Loading metadata",
      status: "pending",
      isSubstep: true,
      parentId: "fetch",
    });
    steps.push({
      id: "transcript",
      label: "Extracting transcript",
      status: "pending",
      isSubstep: true,
      parentId: "fetch",
    });
    steps.push({
      id: "chapters",
      label: "Detecting chapters",
      status: "pending",
      isSubstep: true,
      parentId: "fetch",
    });

    // TRANSLATE GROUP (conditional)
    if (
      options.aiEnabled &&
      options.needsTranslation &&
      options.outputLanguageName
    ) {
      steps.push({
        id: "translate",
        label: `Translating to ${options.outputLanguageName}`,
        status: "pending",
      });
      steps.push({
        id: "translate-prep",
        label: "Preparing chunks",
        status: "pending",
        isSubstep: true,
        parentId: "translate",
      });
      steps.push({
        id: "translate-content",
        label: "Translating content",
        status: "pending",
        isSubstep: true,
        parentId: "translate",
      });
      steps.push({
        id: "translate-merge",
        label: "Merging results",
        status: "pending",
        isSubstep: true,
        parentId: "translate",
      });
    }

    // AI GROUP
    if (options.aiEnabled) {
      steps.push({
        id: "ai",
        label: "Generating AI summary",
        status: "pending",
      });
      steps.push({
        id: "analyze",
        label: "Analyzing content",
        status: "pending",
        isSubstep: true,
        parentId: "ai",
      });
      steps.push({
        id: "request-summary",
        label: "Requesting summary",
        status: "pending",
        isSubstep: true,
        parentId: "ai",
      });
      steps.push({
        id: "summary",
        label: "Creating summary",
        status: "pending",
        isSubstep: true,
        parentId: "ai",
      });
      steps.push({
        id: "tldr",
        label: "Extracting TLDR",
        status: "pending",
        isSubstep: true,
        parentId: "ai",
      });

      // Action items extraction (conditional)
      if (options.actionItemsEnabled) {
        steps.push({
          id: "action-items",
          label: "Extracting action items",
          status: "pending",
          isSubstep: true,
          parentId: "ai",
        });
      }
    } else {
      // AI-free mode: generate copy prompts
      steps.push({
        id: "prompts",
        label: "Generating copy prompts",
        status: "pending",
      });
    }

    // FINALIZE GROUP
    steps.push({ id: "finalize", label: "Finalizing", status: "pending" });
    steps.push({
      id: "format",
      label: "Building note structure",
      status: "pending",
      isSubstep: true,
      parentId: "finalize",
    });
    steps.push({
      id: "craft",
      label: "Sending to Craft",
      status: "pending",
      isSubstep: true,
      parentId: "finalize",
    });
  }

  return steps;
}

export function updateStepStatus(
  steps: ProcessStep[],
  stepId: string,
  status: StepStatus,
  time?: number,
  error?: string,
): ProcessStep[] {
  return steps.map((step) =>
    step.id === stepId ? { ...step, status, time, error } : step,
  );
}
