# Craftie Technical Patterns Learned

**Date**: 2025-12-19
**Project**: youtube-digest-hub (Craftie)
**Purpose**: Technical patterns for future reference

---

## 1. Motion for React Patterns

### When to Use layoutId
```tsx
// CORRECT: Same element repositioning
<motion.div layoutId="card" /> // in ListItem
<motion.div layoutId="card" /> // in ExpandedCard (same card, different position)
```

### When NOT to Use layoutId
```tsx
// WRONG: Wizard step transitions (completely different content)
// This causes multiple MORPH cycles and jank

// CORRECT: Simple crossfade for wizard steps
<AnimatePresence mode="wait">
  {activeStep === "config" && (
    <motion.div
      key="config"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
    >
      <VideoConfigStep />
    </motion.div>
  )}
</AnimatePresence>
```

### Component Preloading
```tsx
// Preload next step while on current step
useEffect(() => {
  if (activeStep === "config") {
    import("./steps/ProcessingStep");
  } else if (activeStep === "processing") {
    import("./steps/ResultsStep");
  }
}, [activeStep]);
```

---

## 2. API Boundary Sanitization

### Recursive Nested Structure Validation
```typescript
// Problem: Craft API rejects undefined in nested blocks
// Solution: Recursive sanitization

function ensureMarkdown(blocks: CraftApiBlock[]): CraftApiBlock[] {
  return blocks.map(block => ({
    ...block,
    markdown: block.markdown ?? "",  // Default empty string
    content: block.content 
      ? ensureMarkdown(block.content)  // Recurse into children
      : undefined
  }));
}

// Usage: Always call before API request
const sanitizedBlocks = ensureMarkdown(blocks);
await craftApi.addBlocks(sanitizedBlocks);
```

### API Position Format Differences
```typescript
// Daily Notes API
position: { position: 'end', date: 'today' }

// Documents API (with documentId)
position: { position: 'end', pageId: config.documentId }

// LESSON: Same API, different endpoints = different contracts
```

---

## 3. SSE Streaming Patterns

### Backend Event Types
```typescript
type SSEEvent = 
  | { type: 'step', step: string, status: string }
  | { type: 'ai-chunk', text: string }
  | { type: 'tier-progress', stage: string, progress: number }
  | { type: 'translation-focus', current: number, total: number }
  | { type: 'craft-progress', blocksAdded: number }
  | { type: 'complete', result: ProcessingResult }
  | { type: 'error', message: string };
```

### Frontend Hook Pattern
```typescript
// hooks/useProcessStream.ts
const [tierProgress, setTierProgress] = useState<TierProgress | null>(null);

// Event handler
eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  
  switch (data.type) {
    case 'tier-progress':
      setTierProgress({
        stage: data.stage,
        progress: data.progress
      });
      break;
    // ... other events
  }
};
```

### Progress Display Pattern
```tsx
// components/ProcessingSteps.tsx
function getStageName(stage: string): string {
  const stageNames: Record<string, string> = {
    'chunk-summaries': 'Analyzing segments',
    'synthesis': 'Synthesizing summary',
    'topic-extraction': 'Identifying topics',
    'section-summaries': 'Summarizing sections'
  };
  return stageNames[stage] || stage;
}
```

---

## 4. XState Patterns

### Explicit Event Payloads
```typescript
// WRONG: Implicit/missing fields
send({ type: 'PROCESS_COMPLETE', result });

// CORRECT: Explicit all fields
send({ 
  type: 'PROCESS_COMPLETE', 
  result: result.result,
  mcpPrompts: result.mcpPrompts,  // Must be explicit!
  manualPrompts: result.manualPrompts 
});
```

### Controlled Checkbox with Nullish Coalescing
```tsx
// Problem: XState-derived state may be undefined initially
// Solution: Nullish coalescing

<Checkbox
  checked={config.aiSummaryEnabled ?? true}  // Default true
  onCheckedChange={(checked) => 
    send({ type: 'UPDATE_CONFIG', aiSummaryEnabled: checked })
  }
/>
```

### Don't Gate User Toggles Behind Unrelated Conditions
```typescript
// WRONG: Action items gated by API key
actionItemsEnabled: aiEnabledWithKey && config.actionItemsEnabled

// CORRECT: Action items controlled by user toggle only
actionItemsEnabled: config.actionItemsEnabled
```

---

## 5. Multi-Provider AI Pattern

### Provider Configuration
```typescript
interface AIProvider {
  id: string;
  name: string;
  models: AIModel[];
  defaultModel: string;
}

interface AIModel {
  id: string;
  name: string;
  contextWindow: number;
  supportsStreaming: boolean;
  supportsStructuredOutput: boolean;
}
```

### Tiered Processing by Duration
```typescript
function getTier(durationMinutes: number): ProcessingTier {
  if (durationMinutes <= 15) return 'SHORT';
  if (durationMinutes <= 45) return 'MEDIUM';
  if (durationMinutes <= 90) return 'LONG';
  return 'EXTENDED';
}

const TIER_CONFIG = {
  SHORT: { approach: 'single-pass', maxSections: 5, timeout: 90 },
  MEDIUM: { approach: 'adaptive', maxSections: 8, timeout: 120 },
  LONG: { approach: 'two-pass', maxSections: 10, timeout: 150 },
  EXTENDED: { approach: 'hierarchical', maxSections: 12, timeout: 210 }
};
```

---

## 6. Debugging Workflow

### Data Flow Tracing
```typescript
// Add logs at each handoff point
console.log('[HeroSection] config:', JSON.stringify(config));
console.log('[API] request:', JSON.stringify(body));
console.log('[Generator] options:', JSON.stringify(options));
console.log('[Hook] event:', JSON.stringify(data));
console.log('[Component] props:', JSON.stringify(props));
```

### Template for Data Flow
```
UserConfig → HeroSection → API/stream → Generator → SSE → 
useProcessStream → PROCESS_COMPLETE → XState → Component
```

### Comprehensive Bug Search
```bash
# Always search for pattern across entire codebase
rg "date: 'today'" --type ts
rg "position: { position:" --type ts
```

---

## 7. Next.js / Turbopack Gotchas

### Server-Side Lib Files Don't Hot Reload
```bash
# When changing files in lib/ that are server-side only:
rm -rf .next && pnpm dev

# This is a Turbopack limitation, not a bug
```

### Route Handler Caching
```typescript
// Force dynamic for API routes that shouldn't cache
export const dynamic = 'force-dynamic';
export const runtime = 'edge'; // or 'nodejs'
```

---

## 8. Brand Voice Patterns

### Apple + Chibi Style
```typescript
const COPY_EXAMPLES = {
  apple: [
    "Keep up with everything",
    "Built for this. Only this.",
    "Simple as that.",
    "Everything in one place, ready to use."
  ],
  chibi: [
    "Pinky promise",
    "BFFs only", 
    "Oddly satisfying",
    "(in a good way!)",
    "Honestly, can't go wrong!"
  ],
  rules: [
    "NO 'we' - use product name as subject",
    "NOT arrogant - warm and welcoming",
    "Show don't tell"
  ]
};
```

---

## Tags

`motion-react` `xstate` `sse-streaming` `craft-api` `multi-provider-ai` `debugging` `nextjs`
