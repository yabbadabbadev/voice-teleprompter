# Distinguish Upcoming vs. Just-Recognized Word Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Always highlight the *next unread* word with the blue `active` style, confirm the *just-recognized* word as `read` with a brief (~700 ms) green flash, and allow confirming the exact pending word (`0`, after `R`, or after clicking / manual re-anchor).

**Architecture:** Keep `AlignmentEngine.cursorWordIndex` anchored on the last matched word (Approach A), adding an internal `pendingCurrentWord` flag so the current pending word can be confirmed on voice match. Project `activeWordIndex` and a short-lived green flash state (`recognizedFlash`) inside `PrompterView`, driven by CSS custom properties and alternating keyframes so no timers or DOM remounts are required.

**Tech Stack:** React 19, TypeScript, plain CSS with custom properties, Vitest + `@vitest/browser-playwright` + `@yabbadabbadev/pepito/react`, Oxlint, Vite.

**Spec:** `docs/superpowers/specs/2026-12-22-recognized-vs-upcoming-word-design.md`

## Global Constraints

- `src/core/` must remain pure TypeScript with zero DOM, `window`, or React dependencies.
- Keep all `SpeechRecognition` / `webkitSpeechRecognition` code strictly inside `src/speech/`.
- Default to `allowBlockRestart: false`; do not break stale `finalText` suppression (`ignoredFinalTokens`).
- Do not duplicate `minScore` or alignment matching logic inside React components.
- Reuse existing CSS custom properties in `src/styles/tokens.css` (`--accent-active-bg`, `--status-listening`).
- Respect `@media (prefers-reduced-motion: reduce)` by disabling the flash animation.
- Leave `DebugDrawer`, `PrompterHud`, and `SpeechProvider` unchanged.
- Follow TDD (RED -> GREEN -> commit) and verify with `npm run lint`, `npm test -- --run`, and `npm run build`.

## Review Focus

- **Replaying the exact same transcript immediately after confirming word `0`** (e.g. interim `"sabías"` replayed as final `"sabías"`): must NOT re-emit `advanced: true` or re-trigger the flash. (Pinned in Task 1.)
- **Stale `finalText` replay after `restartCurrentBlock()` or `setCursor(i)`**: must NOT confirm word `i` or clear `pendingCurrentWord` until new speech matches. (Pinned in Task 1.)
- **Single stray stopword at a pending word** (e.g. script starts with `"El gato"`, speaker says `"el"`): must NOT confirm word `0` because `requiredContentMatches` still requires at least 1 content match. (Pinned in Task 1.)
- **Recognizing the very last word of the script**: all words become `read`, the final word gets `data-recognized-recent="true"`, zero words have `data-state="active"`, and smooth scroll clamps to `script.tokens.length - 1` without error. (Pinned in Task 2.)
- **Manual re-anchor (`R`, click, `ArrowDown`/`ArrowUp`, wheel, or auto-scroll cursor step) right after a voice match**: resets `activeWordIndex` to that target word (no `+1` offset) and clears `data-recognized-recent`. (Pinned in Task 2.)

## File Structure

- Modify: `src/core/alignmentEngine.ts` — add `pendingCurrentWord` flag so `endIdx === cursorWordIndex` can confirm the pending word once when `score >= minScore`.
- Modify: `tests/alignmentEngine.test.ts` — unit tests for confirming initial word `0`, confirming after `setCursor`/`restartCurrentBlock`, replay suppression, stale `finalText` guard, and stray stopword rejection.
- Modify: `src/styles/tokens.css` — add `--accent-recognized-bg: rgba(34, 197, 94, 0.28);`.
- Modify: `src/styles/app.css` — add ~700 ms alternating green flash keyframes on `.prompter-word[data-recognized-recent='true']` and disable under `prefers-reduced-motion: reduce`.
- Modify: `src/components/PrompterView.tsx` — project `activeWordIndex` (next unread word), maintain `recognizedFlash` state (`{ wordIndex, phase: 'a' | 'b' } | null`), reset on script change / `R` / click / manual scroll / auto-scroll, and point smooth rAF scrolling at `Math.min(activeWordIndex, script.tokens.length - 1)`.
- Modify: `tests/prompterFlow.test.tsx` — update `word-6` -> `word-7` assertion and add end-to-end tests for word `0` confirmation, end-of-script completion, and manual re-anchor clearing `data-recognized-recent`.

---

### Task 1: Confirm pending current word in `AlignmentEngine`

**Files:**
- Modify: `src/core/alignmentEngine.ts:95-245`
- Test: `tests/alignmentEngine.test.ts`

**Interfaces:**
- Consumes: existing `AlignmentEngine`, `AlignmentResult`, `TranscriptEvent` in `src/core/alignmentEngine.ts` and `src/core/types.ts`.
- Produces: unchanged public API on `AlignmentEngine`; `processTranscript(event)` now returns `{ cursorWordIndex: i, advanced: true, ... }` when `cursorWordIndex === i` is pending (initial `0`, or right after `setCursor(i)` / `restartCurrentBlock()`) and `bestForward.endIdx === i` with `bestForward.score >= this.config.minScore`.

- [ ] **Step 1: Write failing tests in `tests/alignmentEngine.test.ts`**

Add tests covering:
- Initial pending word `0`: speaking `'sabías'` returns `advanced: true` and `cursorWordIndex: 0`; replaying `'sabías'` (as `finalText`) returns `advanced: false` and `cursorWordIndex: 0`.
- Pending word after `setCursor(13)` / `restartCurrentBlock()`: stale `finalText` replay returns `advanced: false` and leaves word `13` pending; subsequently speaking `'hoy'` returns `advanced: true` and `cursorWordIndex: 13`; repeating `'hoy'` returns `advanced: false`.
- Single stray stopword at word `0`: for `parseScript('El gato salta.')`, speaking `'el'` returns `advanced: false` and `cursorWordIndex: 0`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/alignmentEngine.test.ts`
Expected: FAIL on the new assertions confirming word `0` and word `13` (they currently return `advanced: false`).

- [ ] **Step 3: Implement `pendingCurrentWord` in `src/core/alignmentEngine.ts`**

- Add `private pendingCurrentWord = true;` on `AlignmentEngine`.
- Reset `this.pendingCurrentWord = true;` inside `setCursor()` (which `restartCurrentBlock()` delegates to).
- In `processTranscript()`, accept `bestForward` when:
  `(bestForward.endIdx > this.cursorWordIndex || (bestForward.endIdx === this.cursorWordIndex && this.pendingCurrentWord)) && bestForward.score >= this.config.minScore`.
- On accepting `bestForward` (or `bestBackward`), set `this.pendingCurrentWord = false;`.

- [ ] **Step 4: Run tests to verify Task 1 passes**

Run: `npx vitest run tests/alignmentEngine.test.ts`
Expected: PASS (all existing and new tests green).

- [ ] **Step 5: Commit Task 1**

```bash
git add src/core/alignmentEngine.ts tests/alignmentEngine.test.ts
git commit -m "feat: allow confirming pending current word in AlignmentEngine"
```

---

### Task 2: Project next unread word & green recognition flash in `PrompterView`

**Files:**
- Modify: `src/styles/tokens.css:12-17`
- Modify: `src/styles/app.css:500-528`
- Modify: `src/components/PrompterView.tsx:55-390,545-590`
- Test: `tests/prompterFlow.test.tsx`

**Interfaces:**
- Consumes: `AlignmentEngine.processTranscript()` returning `advanced: true` for both confirmed pending words and forward advances (Task 1).
- Produces:
  - CSS token `--accent-recognized-bg: rgba(34, 197, 94, 0.28);` in `src/styles/tokens.css`.
  - Word DOM attributes in `PrompterView`:
    - `data-state`: `'read' | 'active' | 'upcoming'` (computed against `activeWordIndex`, where `activeWordIndex` is `result.cursorWordIndex + 1` after a voice match and `cursorWordIndex` when pending).
    - `data-recognized-recent="true"` and `data-flash-phase="a" | "b"` on the last voice-recognized word (absent after reset/manual navigation).

- [ ] **Step 1: Update existing test and write failing tests in `tests/prompterFlow.test.tsx`**

- Update the existing transcript assertion in `'tracks voice transcripts, restarts current block with R, ...'`: after emitting `'segunda frase gancho'`, assert `word-6` has `data-state="read"` and `data-recognized-recent="true"`, and `word-7` has `data-state="active"`. After pressing `'r'`, assert `word-4` has `data-state="active"` and `word-6` no longer has `data-recognized-recent`.
- Add test: `'confirms initial word 0 and advances active focus to word 1, then finishes with no active word on the last word'`:
  - Script: `'¿Sabías esto ahora?'` (words `0:¿Sabías`, `1:esto`, `2:ahora?`).
  - Initially `word-0` is `active`.
  - Emit `'sabías'` → `word-0` is `read` with `data-recognized-recent="true"`, `word-1` is `active`.
  - Emit `'sabías esto ahora'` → `word-0`, `word-1`, `word-2` are all `read`; `word-2` has `data-recognized-recent="true"`; none of `word-0..2` has `data-state="active"`.
- Add test: `'clears recent recognition marker and returns to pending highlight on word click and ArrowDown'`:
  - After emitting `'dos tres'` on `'Uno dos tres cuatro cinco.'`, `word-2` is `read` + `data-recognized-recent="true"` and `word-3` is `active`.
  - Clicking `word-1` makes `word-1` `active` and removes `data-recognized-recent` from `word-2`.
  - Pressing `ArrowDown` moves `active` away from `word-1` without setting `data-recognized-recent`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/prompterFlow.test.tsx`
Expected: FAIL because `active` still sits on `result.cursorWordIndex` (`word-6` instead of `word-7`, `word-0` instead of `word-1`) and `data-recognized-recent` is not rendered.

- [ ] **Step 3: Add `--accent-recognized-bg` and flash keyframes in `src/styles/tokens.css` and `src/styles/app.css`**

- In `src/styles/tokens.css`, add `--accent-recognized-bg: rgba(34, 197, 94, 0.28);` right after `--accent-active-bg`.
- In `src/styles/app.css`, define two identical `@keyframes` (`prompter-word-flash-a` and `prompter-word-flash-b`, `700ms ease-out`, no `forwards` fill mode) starting at `background-color: var(--accent-recognized-bg); box-shadow: 0 0 0 2px var(--accent-recognized-bg); opacity: 0.95;` and fading to `background-color: transparent; box-shadow: 0 0 0 0 transparent; opacity: 0.35;`.
- Attach them to `.prompter-word[data-recognized-recent='true'][data-flash-phase='a']` and `[data-flash-phase='b']`.
- Under `@media (prefers-reduced-motion: reduce)`, add `.prompter-word[data-recognized-recent='true'] { animation: none; }`.

- [ ] **Step 4: Project `activeWordIndex` and `recognizedFlash` in `src/components/PrompterView.tsx`**

- Add state:
  - `const [activeWordIndex, setActiveWordIndex] = useState(0);`
  - `const [recognizedFlash, setRecognizedFlash] = useState<{ wordIndex: number; phase: 'a' | 'b' } | null>(null);`
- Add `const activeWordRef = useRef(0);` and keep it synced whenever `activeWordIndex` changes (and reset to `0` on script change along with `setActiveWordIndex(0)` and `setRecognizedFlash(null)`).
- Update `setCursorAndSync(wordIndex)` (used by `click`, `ArrowUp`/`ArrowDown`, wheel, and auto-scroll), `handleRestartBlock()`, and turning auto-scroll on in `handleToggleAutoScroll()`: clear `recognizedFlash` to `null` (and in `setCursorAndSync` / `handleRestartBlock`, set both `cursorRef.current` / `cursorWordIndex` AND `activeWordRef.current` / `activeWordIndex` to the targeted word).
- In the `provider.onTranscript` callback: when `result.advanced` is `true`, compute `nextActive = result.cursorWordIndex + 1` (can equal `script.tokens.length` after the final word), update `cursorRef.current` / `cursorWordIndex` to `result.cursorWordIndex`, update `activeWordRef.current` / `activeWordIndex` to `nextActive`, and toggle `recognizedFlash` (`prev?.phase === 'a' ? 'b' : 'a'`) on `result.cursorWordIndex`.
- In the smooth rAF scroll loop (voice-following branch), look up `const scrollTargetIndex = Math.min(activeWordRef.current, script.tokens.length - 1);` (when `script.tokens.length > 0`) instead of `cursorRef.current`.
- Render each word's `data-state` against `activeWordIndex`, and add `data-recognized-recent="true"` + `data-flash-phase={recognizedFlash.phase}` when `recognizedFlash?.wordIndex === token.index`.

- [ ] **Step 5: Run verification suite**

Run: `npm run lint && npm test -- --run && npm run build`
Expected: all lint checks, all Vitest browser/unit tests, `tsc -b`, and Vite production build succeed with exit code `0`.

- [ ] **Step 6: Commit Task 2**

```bash
git add src/styles/tokens.css src/styles/app.css src/components/PrompterView.tsx tests/prompterFlow.test.tsx
git commit -m "feat: highlight next unread word and flash recognized word green"
```
