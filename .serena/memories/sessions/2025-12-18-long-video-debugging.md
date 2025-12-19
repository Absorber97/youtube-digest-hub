# Session: Long Video Processing Debugging
**Date**: 2025-12-18
**Project**: youtube-digest-hub (Craftie)
**Status**: Fixes implemented, awaiting commit

---

## Session Objectives
1. Debug Craft API 400 error for 1h+ video with Burmese translation
2. Improve UX for long video processing (show progress instead of "waiting...")

---

## Completed Fixes

### Fix 1: Craft API Undefined Markdown Bug

**Problem**: Craft API rejected blocks with `markdown: undefined`, causing 400 errors.

**Root Cause**: Some `CraftApiBlock` objects created without explicit `markdown` field.

**Solution**: Added recursive sanitization layer before sending to Craft API.

**Files Modified**:
```
lib/craft/api-client.ts          # ensureMarkdown() + findBlocksWithUndefinedMarkdown()
lib/craft/formatter.ts           # Fixed missing markdown on line block (~line 1000)
app/api/process/stream/route.ts  # Added countUndefinedMarkdown() validation
```

**Key Pattern**:
```typescript
function ensureMarkdown(blocks: CraftApiBlock[]): CraftApiBlock[] {
  return blocks.map(block => ({
    ...block,
    markdown: block.markdown ?? "",
    content: block.content ? ensureMarkdown(block.content) : undefined
  }));
}
```

### Fix 2: Tier Progress Streaming UI

**Problem**: Users saw static "Waiting for AI response..." for 2+ minutes during long videos.

**Root Cause**: Backend sent `tier-progress` events but frontend ignored them.

**Solution**: Added frontend handler + progress bar UI.

**Files Modified**:
```
hooks/useProcessStream.ts                    # TierProgress state + event handler
components/ProcessingSteps.tsx               # Progress bar UI + getStageName()
components/hero/steps/ProcessingStep.tsx     # Prop passthrough
components/hero/HeroSection.tsx              # Wire up tierProgress
```

**Stage Labels**:
| Stage | Display Name |
|-------|-------------|
| chunk-summaries | Analyzing segments |
| synthesis | Synthesizing summary |
| topic-extraction | Identifying topics |
| section-summaries | Summarizing sections |

---

## Architecture Reference

### Video Processing Tiers
| Duration | Tier | Approach | Sections |
|----------|------|----------|----------|
| ≤15 min | SHORT | single-pass | 3-5 |
| 15-45 min | MEDIUM | adaptive | 5-8 |
| 45-90 min | LONG | two-pass | 6-10 |
| 90+ min | EXTENDED | hierarchical | 8-12 |

### SSE Event Flow
```
Backend (stream/route.ts)
    ↓ SSE
Frontend (useProcessStream.ts)
    ↓ state
ProcessingSteps.tsx (UI)
```

**Events**: `step`, `ai-chunk`, `tier-progress`, `translation-focus`, `craft-progress`, `complete`, `error`

---

## Uncommitted Files
```
lib/craft/api-client.ts
lib/craft/formatter.ts
app/api/process/stream/route.ts
hooks/useProcessStream.ts
components/ProcessingSteps.tsx
components/hero/steps/ProcessingStep.tsx
components/hero/HeroSection.tsx
```

---

## Next Steps
1. [ ] Test: Retry 1h+ Burmese video translation
2. [ ] Verify: Check logs for "undefined markdown" warnings
3. [ ] Commit: Stage and commit with message like:
   ```
   fix: resolve Craft API undefined markdown + add tier progress UI
   
   - Add ensureMarkdown() sanitization for all Craft blocks
   - Handle tier-progress events in frontend
   - Show progress bar for long video AI processing
   ```
4. [ ] Consider: Extract TierProgress type to shared types file

---

## Related Specs
- `.factory/docs/2025-12-17-fix-craft-api-undefined-markdown-bug-add-diagnostic-logging.md`
- `.factory/docs/2025-12-18-enhanced-streaming-progress-for-long-video-processing.md`

---

## Key Learnings
1. **Always sanitize nested structures**: Craft API validates deeply nested `content` arrays
2. **Backend sends more than frontend handles**: Check for unused SSE events when debugging UX gaps
3. **Long video processing is multi-stage**: hierarchical approach splits into chunk→synthesize phases
