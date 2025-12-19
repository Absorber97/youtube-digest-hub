# Craft MCP Integration Session - 2025-12-18

## Session Summary
Implemented Craft MCP integration for YouTube Digest Hub's AI-free mode, allowing users to use their own AI subscriptions (Claude/ChatGPT) via Craft MCP instead of in-app AI.

## Strategy

### Problem Statement
Users without API keys want to process YouTube transcripts using their existing AI subscriptions (ChatGPT Pro, Claude Pro) connected via Craft MCP.

### Solution Design (Validated via MCQ)
1. **Two Prompt Types**: MCP prompt (done-for-you) + Manual prompts (existing)
2. **UI**: Tabbed interface in PromptCopyPanel
3. **Placeholders**: Document sections with `[AI will fill this...]` markers
4. **Features**: TLDR, AI Summary, Action Items, Translation (all 4)

## MCQ Clarifications Gathered

### Round 1 - Initial
- UI Location: Inside Video Preview Card
- MCP URL: User handles their own Craft MCP setup
- Doc Structure: Same as app outputs with placeholders
- Features: All 4 (Summary, TLDR, Action Items, Translation)

### Round 2 - Post-Research Validation
- Mode Trigger: Auto-select when no API key + always show choice
- MCP Setup: User handles + we provide guide links
- Doc Reference: Same exact output as current app
- Existing UI: Two prompt types (MCP + Manual)
- Output Target: Fill placeholders

## Implementation Progress

### Completed Steps
1. ✅ Add `CRAFT_MCP_PROMPT` to `lib/prompts/templates.ts`
2. ✅ Add `generateCraftMcpPrompt()` to `lib/prompts/generator.ts`
3. ✅ Update `PromptCopyPanel.tsx` with tabs UI (MCP | Manual)
4. ✅ Update `formatter.ts` placeholders for aiFreeMode
5. ✅ Update `route.ts` to use new `generateCopyPrompts` API
6. ✅ Type check and lint passing

### Files Modified (7 files)

| File | Changes |
|------|---------|
| `lib/prompts/templates.ts` | +71 lines - Added CRAFT_MCP_PROMPT, new params |
| `lib/prompts/generator.ts` | +65 lines - Added generateCraftMcpPrompt(), CopyPromptsOptions |
| `components/PromptCopyPanel.tsx` | +242 lines - Complete redesign with tabs |
| `lib/craft/formatter.ts` | +34 lines - Updated placeholders, added actionItemsEnabled |
| `app/api/process/stream/route.ts` | +15 lines - New API call, returns mcpPrompt + manualPrompts |
| `lib/machines/workflowMachine.ts` | +4 lines - Added mcpPrompt, manualPrompts to ProcessingResult |
| `components/hero/steps/ResultsStep.tsx` | +8 lines - Pass new props to PromptCopyPanel |

## Key Code References

### MCP Prompt Template (`lib/prompts/templates.ts:143-193`)
```typescript
export const CRAFT_MCP_PROMPT: PromptTemplate = {
  id: "craft-mcp",
  title: "Craft MCP Prompt",
  description: "Works with Claude/ChatGPT connected to Craft MCP",
  category: "mcp",
  generate: (params) => {
    // Dynamic prompt based on actionItemsEnabled, translationEnabled
  }
};
```

### New API (`lib/prompts/generator.ts:31-60`)
```typescript
export function generateCraftMcpPrompt(
  videoData: VideoData,
  options: CopyPromptsOptions = {},
): GeneratedPrompt
```

### Combined Generator (`lib/prompts/generator.ts:138-147`)
```typescript
export function generateCopyPrompts(
  videoData: VideoData,
  transcript: TranscriptSegment[],
  options: CopyPromptsOptions = {},
): { mcpPrompt: GeneratedPrompt; manualPrompts: GeneratedPrompt[] }
```

### Placeholder Format (`lib/craft/formatter.ts`)
- TLDR: `[AI will fill this - 2-3 sentences with specific names/topics]`
- AI Summary: `[AI will fill this with 5-7 timestamped sections]`
- Action Items: `[AI will fill this with actionable tasks, tips, and resources]`

## MCP Setup Guide Links
- Claude: https://www.craft.do/imagine/guide/mcp/claude
- ChatGPT: https://www.craft.do/imagine/guide/mcp/chatgpt
- General: https://www.craft.do/imagine/guide/mcp/mcp

## Related Specs/Docs

1. `/Users/oak/Downloads/Core/Dev/Craft/.factory/docs/2025-12-18-craft-mcp-integration-final-implementation-spec.md`
2. `/Users/oak/Downloads/Core/Dev/Craft/.factory/docs/2025-12-18-craft-mcp-integration-detailed-implementation-steps.md`
3. `/Users/oak/.factory/oak-management/artifacts/improved-prompts/2025-12-17/craft-mcp-universal-prompt-final.md`
4. `/Users/oak/.factory/oak-management/artifacts/improved-prompts/2025-12-17/craft-mcp-prompt-template-planning.md`

## Next Steps

### Immediate
1. **Commit changes** - All 7 modified files ready
2. **Test UI** - Verify tabs work, MCP prompt generates correctly
3. **Test end-to-end** - Process video in AI-free mode, verify placeholders

### Future Enhancements
1. Add AI mode selection radio in VideoConfigStep (auto-select based on API key presence)
2. Deep link to Claude/ChatGPT settings for MCP setup
3. In-app MCP setup wizard

## Git Status (Uncommitted)
```
modified:   app/api/process/stream/route.ts
modified:   components/PromptCopyPanel.tsx
modified:   components/hero/steps/ResultsStep.tsx
modified:   lib/craft/formatter.ts
modified:   lib/machines/workflowMachine.ts
modified:   lib/prompts/generator.ts
modified:   lib/prompts/templates.ts
```

## Session Context
- **Project**: YouTube Digest Hub (Craftie)
- **Branch**: main
- **Last Commit**: 07ba8a9 (feat: add tier progress tracking)
- **TypeScript**: Passing
- **Lint**: Passing (only pre-existing warnings)

## Handoff Notes
All implementation is complete and type-safe. Ready for:
1. Code review
2. Git commit
3. Manual testing of AI-free mode with new tabbed UI
4. Testing Craft MCP integration with actual Claude/ChatGPT connectors
