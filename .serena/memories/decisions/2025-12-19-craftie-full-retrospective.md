# Craftie (youtube-digest-hub) - Full Project Retrospective

**Date**: 2025-12-19
**Project**: youtube-digest-hub (Craftie)
**Competition**: Craft Winter Challenge 2025
**Result**: Mini Award (targeting Grand Prize with next project)

---

## Project Timeline

| Phase | Dates | Focus |
|-------|-------|-------|
| Research | Dec 6-7 | Craft API, competition analysis, idea validation |
| Foundation | Dec 7-13 | Core architecture, AI integration, Craft API |
| Features | Dec 13-17 | Multi-provider, tiered processing, translations |
| Polish | Dec 17-19 | MCP integration, copy, animations, bugs |

---

## Key Git Commits (Significant Milestones)

```
db5be62 - feat: Add comprehensive Craftie Codex documentation
3d348e6 - feat: Implement MCP chunked prompts redesign
311ecf8 - feat: Redesign Copy AI Prompts panel
6b746e4 - feat: Add detailed FAQ and Features copy update with Apple + Chibi style
1f8f256 - feat: Enhance animations for step transitions
052f7fd - fix: replace layoutId morphing with simple crossfade
360cc19 - feat: Overhaul default provider system with Anthropic support
4fd3fc1 - feat: implement Craft MCP integration for AI-free mode
ac4917f - feat: implement proactive chunked upload for large Craft payloads
24ad72a - fix: resolve layout animation issues
65ec4fd - feat: Rename project from YouTube Digest Hub to Craftie
ac1ee0a - feat: implement tiered video summarization strategy
```

---

## Technical Decisions Made

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Simple crossfade for wizard | layoutId wrong pattern for different layouts | Fixed jank |
| ensureMarkdown() sanitization | Craft API validates nested structures deeply | Fixed 400 errors |
| tier-progress SSE events | Long videos need progress feedback | Fixed "stuck" UX |
| pageId for Documents API | Different endpoints need different formats | Fixed validation |
| Multi-provider AI | User freedom, no lock-in | Differentiator |
| MCP integration | AI-free mode for existing subscribers | Unique feature |

---

## Files Modified (Key Architecture)

### Core Processing
- `lib/ai/tiered-processor.ts` - Adaptive video processing by duration
- `lib/craft/api-client.ts` - Craft API client with sanitization
- `lib/craft/adaptive-uploader.ts` - Chunked upload with retry
- `lib/craft/formatter.ts` - Block formatting for Craft

### State & Streaming
- `lib/machines/workflowMachine.ts` - XState workflow
- `hooks/useProcessStream.ts` - SSE event handling
- `app/api/process/stream/route.ts` - Backend streaming

### UI Components
- `components/hero/HeroSection.tsx` - Main workflow UI
- `components/PromptCopyPanel.tsx` - MCP/Manual prompts
- `components/ProcessingSteps.tsx` - Progress display

### Prompts
- `lib/prompts/generator.ts` - Prompt generation
- `lib/prompts/templates.ts` - Prompt templates
- `lib/prompts/chunker.ts` - Long video chunking

---

## Session Memories Referenced

| Memory | Path | Purpose |
|--------|------|---------|
| MCP Integration | `.serena/memories/sessions/2025-12-18-craft-mcp-integration-session.md` | MCP feature design |
| Long Video Debug | `.serena/memories/sessions/2025-12-18-long-video-debugging.md` | Tier progress fix |
| Motion Animation | `.serena/memories/2025-12-17-motion-layout-animation-session.md` | layoutId to crossfade |
| FAQ Copy | `.factory/memories/2025-12-18-faq-features-copy-session.json` | Brand voice |
| Debug Session | `.factory/memories/craftie-debug-session-2025-12-18.json` | Position format bugs |

---

## Failures & Recoveries

### 1. layoutId Animation Jank
- **Issue**: Wizard step transitions stuck, multiple MORPH cycles
- **Root Cause**: layoutId designed for same element repositioning, not wizard steps
- **Recovery**: Switched to simple opacity crossfade
- **Time Lost**: ~3 hours debugging
- **Prevention**: Understand animation pattern applicability first

### 2. Craft API 400 Errors on Long Videos
- **Issue**: Large payloads rejected with validation errors
- **Root Cause**: undefined markdown in nested blocks
- **Recovery**: Added ensureMarkdown() recursive sanitization
- **Time Lost**: ~2 hours debugging
- **Prevention**: Always sanitize nested structures at API boundaries

### 3. Static Loading for Long Operations
- **Issue**: Users thought app was stuck during 2+ min processing
- **Root Cause**: tier-progress events sent but not handled
- **Recovery**: Added progress bar UI and event handler
- **Time Lost**: ~1 hour
- **Prevention**: Audit all backend events, ensure frontend handles them

### 4. Position Format Mismatch
- **Issue**: Documents API rejected date:'today' format
- **Root Cause**: Different endpoints need different position formats
- **Recovery**: Use pageId for Documents API
- **Time Lost**: ~1.5 hours debugging 3 locations
- **Prevention**: Always grep for pattern across codebase

---

## Next Project Recommendations

### Pre-Implementation
1. MCQ clarification before any implementation
2. Spec mode for complex architectural decisions
3. Research competition winners for category alignment

### Architecture
1. Multi-mode UX from the start (simple + advanced)
2. SSE streaming for any operation > 30 seconds
3. Tiered processing for variable content complexity
4. Sanitization layers at all API boundaries

### UX/Design
1. Apple + Chibi brand voice from day 1
2. Progress indicators, never static loading
3. Error states with actionable solutions
4. Demo video showing real workflow

### Quality
1. Test all checkbox/toggle combinations
2. Check for unused backend events
3. Search comprehensively for duplicate bugs
4. TypeScript + ESLint passing before commit

---

## Competition Lessons

### What Worked
- AI integration (aligns with 75%+ of winners)
- Daily use case (video summarization is habitual)
- Multi-provider flexibility (differentiator)
- MCP integration (unique feature)
- Beautiful native Craft output

### What to Improve
- Demo video could be more polished
- Earlier submission in competition cycle
- More category-specific features

---

## Artifacts Created

| Type | Count | Location |
|------|-------|----------|
| Core Memory Philosophies | 6 | `~/.claude/core-memories/philosophies/` |
| Serena Session Memories | 5+ | `.serena/memories/sessions/` |
| Factory Specs | 10+ | `.factory/docs/` |
| Research Artifacts | 100+ | `oak-management/artifacts/research/` |

---

## Tags

`craft-challenge` `mini-award` `youtube-digest` `philosophy-extraction` `retrospective`
