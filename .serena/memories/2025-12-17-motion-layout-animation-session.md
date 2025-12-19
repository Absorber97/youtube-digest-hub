# Motion Layout Animation Debug Session

**Date**: 2025-12-17  
**Project**: youtube-digest-hub  
**Component**: HeroSection workflow step transitions  
**Status**: Completed - Simple crossfade implemented

---

## Problem Summary

User reported workflow step transitions (VideoConfigStep → ProcessingStep → ResultsStep) were:
- "Abrupt" / "jank"
- "Stuck for a while then transforms"
- "Not smooth and seamless"

---

## Investigation Timeline

### Phase 1: Nested Layout Conflict
**Console Evidence**: Multiple `workflow-card MORPH START` events (6+) when should be 1

**Root Cause**: Inner components had `layout` prop while outer wrapper had `layoutId="workflow-card"`

**Fix Applied**:
- Removed `layout` prop from VideoConfigStep root
- Removed `layout` props from ProcessingStep (both outer and inner)
- Changed inner card from `motion.div` to regular `div`

### Phase 2: LayoutGroup Overhead
**Root Cause**: `LayoutGroup` wrapper caused batch recalculations on every child update

**Fix Applied**: Removed LayoutGroup wrapper entirely

### Phase 3: AnimatePresence Mode
**Root Cause**: `mode="wait"` prevented brief coexistence needed for layoutId morphing

**Fix Applied**: Changed to `mode="sync"`

### Phase 4: Exit Animation Conflict  
**Root Cause**: `exit={{ opacity: 0, filter: "blur(4px)" }}` overrode layoutId morphing

**Fix Applied**: Removed exit props from workflow cards

### Phase 5: Initial Animation Conflict
**Root Cause**: `initial={{ opacity: 0 }}` made incoming element invisible during morph

**Fix Applied**: Changed to `initial={false}` for layoutId elements

### Phase 6: Dynamic Import Latency
**Root Cause**: ProcessingStep chunk loaded on-demand causing "stuck" moment

**Fix Applied**: Added preloading useEffect when entering config step

### Phase 7: FINAL - Wrong Pattern
**Root Cause**: `layoutId` morphing is designed for "same element, different position" - NOT for wizard-style step progression with completely different content

**Console Evidence**: Still 3 MORPH cycles despite all fixes - fundamental mismatch

**Final Fix**: Abandoned layoutId entirely, implemented simple opacity crossfade

---

## Final Implementation

### HeroSection.tsx Changes

```tsx
// BEFORE (broken - layoutId with incompatible layouts)
<AnimatePresence mode="sync">
  {activeStep === "config" && (
    <motion.div
      layoutId="workflow-card"
      initial={false}
      animate={{ opacity: 1, filter: "blur(0px)" }}
      transition={{ layout: { type: "spring", stiffness: 400, damping: 30 } }}
    >
      <VideoConfigStep />
    </motion.div>
  )}
</AnimatePresence>

// AFTER (working - simple crossfade)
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
useEffect(() => {
  if (activeStep === "config") {
    import("./steps/ProcessingStep");
  } else if (activeStep === "processing") {
    import("./steps/ResultsStep");
  }
}, [activeStep]);
```

---

## Key Files

| File | Path |
|------|------|
| Main Component | `components/hero/HeroSection.tsx` |
| Config Step | `components/hero/steps/VideoConfigStep.tsx` |
| Processing Step | `components/hero/steps/ProcessingStep.tsx` |
| Results Step | `components/hero/steps/ResultsStep.tsx` |

---

## Motion for React Best Practices (Learned)

### When to Use layoutId
✅ Same card expanding (App Store example)  
✅ Element repositioning within same DOM tree  
✅ Both elements briefly coexist during transition  

### When NOT to Use layoutId
❌ Wizard step progression (different content)  
❌ Completely different heights/layouts  
❌ One element unmounts, another mounts  

### Simple Crossfade Pattern
```tsx
<AnimatePresence mode="wait">
  {condition && (
    <motion.div
      key="unique-key"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
    >
      <Content />
    </motion.div>
  )}
</AnimatePresence>
```

---

## Spec Docs Created

1. `2025-12-17-fix-motion-layout-animation-conflict-remove-nested-layout-props.md`
2. `2025-12-17-fix-abrupt-hero-section-exit-during-step-transitions.md`
3. `2025-12-17-fix-layoutid-morphing-change-animatepresence-mode-from-wait-to-sync.md`
4. `2025-12-17-fix-true-layoutid-morphing-remove-conflicting-exit-animations.md`
5. `2025-12-17-fix-layout-morph-delay-preload-components-and-use-initial-false.md`
6. `2025-12-17-switch-from-layoutid-to-simple-crossfade-for-workflow-steps.md`

---

## Related Session Summary

See session summary at top of conversation for full context including:
- Gemini API fixes (thinkingConfig + structured outputs hang)
- Claude/Anthropic support added
- Duration-based feature gating
- Default provider/model RadioGroup UI
- Quota error propagation fixes

---

## Next Steps (if issues persist)

1. Check if 150ms duration feels right - can adjust to 100-200ms
2. Consider adding slight scale: `initial={{ opacity: 0, scale: 0.98 }}`
3. If height jump is jarring, consider animating container height
4. Profile with React DevTools for re-render issues

---

## Git Reference

Latest commits before this session:
- `9008f41` - feat: add detailed diagnostics and logging for chrome-list-console skill execution
- `ebc9b19` - fix: remove conflicting exit animations for workflow cards to enable true morphing transitions
- `2e9ff85` - Add JSON artifacts for Framer Motion layout animations and related resources

Changes made this session: Not yet committed (working tree has modifications to HeroSection.tsx)
