# Improved Prompt

**Original**: "Hi now, it works for me sometimes, but now I like with my account, or when I tested with my other test users' accounts, nothing is working again..."
**Category**: troubleshooting
**Score**: 2/10 → 8/10 (+6)
**Generated**: 2025-12-17T17:55:00Z

---

## Copy This Prompt:

```
/sc-troubleshoot "

<task>
Debug intermittent failure in YouTube Digest Hub where the app works sporadically—sometimes succeeding, sometimes failing across multiple user accounts on both local (localhost:3000) and Vercel deployments.

Conduct systematic root cause analysis with three parallel investigation tracks:
1. **Live Debugging** - Inspect current browser state and server logs
2. **Infrastructure Research** - Investigate Webshare proxy configuration and API requirements
3. **Scalability Assessment** - Evaluate concurrent user handling (target: 100 simultaneous users with different Craft accounts)
</task>

<context>
**Symptom**: Intermittent failures - works sometimes, fails other times
**Affected**: All test accounts (Steve, Okkar, Putin), both environments
**Environments**: localhost:3000, Vercel production (with bypass token)

**Primary Hypothesis**: Webshare proxy rate limiting or misconfiguration
- API docs: https://apidocs.webshare.io/
- Need to understand: What does Webshare API provide? Is API integration required for proxy stability?

**Why This Matters**: Users report unreliable experience; scaling to 100+ concurrent users requires understanding the failure mode first.
</context>

<credentials>
<!-- Store securely - do not log these values -->
WEBSHARE_API_KEY: php2jkgrwtnl1fsgk5cuwwpz4wwm8guxl2aahlsa
VERCEL_BYPASS_TOKEN: EYbqQSTnmbPG69AiVIJZvWmR5gTMZRXg

CRAFT_API_KEYS:
  - Steve: pdk_f0ff3a0f-07ac-b451-6a21-0d182defe627
  - Okkar: pdk_3b3981d3-9785-a87e-e4bf-8d19cac9167e
  - Putin: pdk_8d8db547-25c6-1705-cf16-c2d185a2167a
</credentials>

<phases>
## Phase 1: Clarifying Questions (MCQ)
Use `oak-mcq-ask` skill to gather context before investigation:
- Which specific operation fails? (transcript fetch, video metadata, digest generation)
- Error type: timeout, auth failure, empty response, or exception?
- Pattern correlation: time of day, video length, channel type?

## Phase 2: Live State Inspection
Use Chrome MCP skills with JIT parameters on active tab (http://localhost:3000/):
- `chrome-console-logs` - Capture errors and warnings
- `chrome-network-requests` - Check failed API calls, status codes, timing
- `chrome-eval` - Inspect app state if needed

Use Next.js dev skills + builtin nextjs MCP:
- Server-side logs and errors
- API route performance

## Phase 3: Vercel Production Debugging
Use Vercel CLI with bypass token:
- `vercel logs` - Recent function invocations
- Check for cold start issues, timeout patterns
- Compare local vs production behavior

## Phase 4: Webshare API Research
Use `exa-web-search` and `exa-code-context`:
- Research Webshare proxy API documentation
- Find usage patterns and rate limits
- Identify if explicit API calls are needed vs just proxy endpoints

Use `ref-search-documentation` and `ref-read-url`:
- Deep dive on https://apidocs.webshare.io/
- Document required configuration

## Phase 5: Scalability Analysis
Evaluate:
- Proxy connection pooling requirements
- Rate limits per IP vs per account
- Concurrent request handling architecture
- Multi-tenant Craft API key rotation strategy

## Phase 6: Instrumentation
Add diagnostic logging for future debugging:
- Request/response timing traces
- Proxy connection status
- Craft API call success/failure rates
- Error categorization (network, auth, rate limit, parsing)
</phases>

<output_format>
Deliver findings as:

1. **Root Cause Summary** (2-3 sentences)
2. **Evidence Table**: symptom → cause → fix
3. **Immediate Fixes**: actionable code changes
4. **Scalability Recommendations**: for 100+ concurrent users
5. **Added Instrumentation**: list of new logs/traces added
6. **MCQ Checkpoint**: clarifying questions before and after research
</output_format>

<execution_principles>
- **End-to-end**: Don't stop at analysis—implement fixes and add instrumentation
- **Batch tool calls**: Read console, network, logs in parallel
- **Tight error handling**: No silent failures in added logging code
- **Behavior-safe**: Preserve existing functionality while adding diagnostics
- **Reconcile findings**: Summarize each phase before proceeding
</execution_principles>

" --ultrathink --seq --task-manage --research --introspect --mcq --tldr
```

---

## Recommendations

### Suggested Droids
> **Primary**: `root-cause-analyst` - Systematic debugging with hypothesis testing
> **Secondary**: `deep-research-agent` - Webshare API investigation
> **Support**: `backend-architect` - Scalability assessment and instrumentation design

### Suggested Mode
> Use `--seq` for sequential thinking (complex 6-phase debugging workflow detected)
> Use `--task-manage` for multi-step orchestration (>3 distinct phases)
> Use `--mcq` for clarifying questions at checkpoints
> Use `--introspect` for self-analysis during debugging

### Suggested Skills
- `oak-mcq-ask` - Gather clarifying context at Phase 1 and post-research
- `chrome-console-logs` - Browser error inspection
- `chrome-network-requests` - API call analysis
- `nextjs-dev-logs` - Server-side debugging
- `exa-web-search` - Webshare API research
- `exa-code-context` - Find proxy implementation patterns
- `ref-search-documentation` - API docs deep dive
- `ref-read-url` - Read apidocs.webshare.io directly
- `sequential-thinking` - Complex multi-phase reasoning
- `vercel-logs` - Production function logs

### Patterns Applied
**Codex Principles**:
- End-to-end execution (analysis → fix → instrumentation)
- Batch tool calls (parallel browser + server inspection)
- Tight error handling (no silent failures in logging)
- Behavior-safe (preserve existing functionality)
- Reconcile TODOs (checkpoint at each phase)

**Claude Enhancements**:
- XML structure (`<task>`, `<context>`, `<phases>`, `<output_format>`)
- Explicit motivation (WHY for each investigation track)
- CoT guidance via `<phases>` breakdown
- Specific output format requested

---

## Transformation Analysis

### Anti-Patterns Fixed
- [x] Stream of consciousness → Structured XML with clear phases
- [x] Scattered credentials → Consolidated `<credentials>` section with security note
- [x] Mixed concerns → Separated into 6 distinct phases
- [x] Too many flags (13) → Optimized to 7 essential flags
- [x] Vague problem ("nothing is working") → Specific symptom description
- [x] No output format → Explicit 6-part deliverable structure
- [x] Filler phrases ("Hi now", "Like I'm thinking") → Removed
- [x] Redundant flags (--eli5 + --human, --brainstorm for debugging) → Consolidated

### Flags Optimized
| Removed | Reason |
|---------|--------|
| `--eli5` | Redundant with `--human` |
| `--brainstorm` | Not a brainstorming task |
| `--oak` | Unclear purpose |
| `--exa` | Implied by `--research` |
| `--ref` | Implied by `--research` |
| `--improve-prompt` | Already improved |

| Kept | Purpose |
|------|---------|
| `--ultrathink` | Complex multi-hypothesis debugging |
| `--seq` | Sequential reasoning across phases |
| `--task-manage` | Multi-step orchestration |
| `--research` | Webshare API investigation |
| `--introspect` | Self-analysis during debugging |
| `--mcq` | Clarifying questions |
| `--tldr` | Summary output |

### Skip Conditions Checked
- [ ] Has XML tags: No (original had none)
- [ ] Already well-structured: No
- [ ] Short prompt (<10 chars): No
- [ ] Direct command: No

---

## Security Notes

⚠️ **Credentials Handling**: The original prompt contained API keys inline. The improved version:
1. Consolidates credentials in a dedicated section
2. Adds reminder not to log sensitive values
3. Suggests environment variable usage for production

For actual execution, consider:
```bash
export WEBSHARE_API_KEY="..."
export VERCEL_BYPASS_TOKEN="..."
```
