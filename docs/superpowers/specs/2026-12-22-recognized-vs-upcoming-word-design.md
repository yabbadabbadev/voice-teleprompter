# Distinguish Upcoming vs. Just-Recognized Word

**Date:** 2026-12-22
**Branch:** `alfupe/Mejora-palabra-reconocida`
**Size:** Small change

## Intent & Why

Two users testing the teleprompter asked the same question: *"Wait, has it already recognized that word?"*

Today, `PrompterView` only tracks a single `cursorWordIndex` with a single `data-state="active"` highlight (`--accent-active-bg`). That same highlight means two opposite things:
- **Waiting to be read** (initial start at word `0`, after pressing `R`, after clicking a word, or after manual `↑/↓`/wheel).
- **Last recognized word** (after `AlignmentEngine` matches speech and sets `cursorWordIndex = endIdx`).

Additionally, because `AlignmentEngine` requires `bestForward.endIdx > this.cursorWordIndex`, speaking the exact pending word (e.g., `¿Sabías` at index `0`, or the first word after `R` / click) does not emit `advanced: true`.

## Goals, Non-Goals & Anti-Goals

**Goals**
- Always place the blue `active` highlight (`--accent-active-bg`) on the **next unread word** waiting to be spoken.
- When voice alignment recognizes word(s), move the recognized word(s) to `read` (`opacity: 0.35`) and trigger a brief green confirmation flash (~700 ms, using `--status-listening` / `#22c55e`) on the last recognized word.
- Allow confirming the **current pending word** (at start `0`, after `R`, or after clicking a word / manual re-anchor) without requiring the speaker to reach the next word first.
- Handle the end of the script cleanly: once the final word is recognized, all words are `read`, the final word flashes green, and no blue `active` highlight remains.
- Keep smooth auto-scroll tracking the next unread word (clamped to the last word once finished).
- Respect `prefers-reduced-motion: reduce` (no flash animation).

**Non-Goals**
- Keeping a persistent green highlight alongside the blue cursor (Option 2 was considered and not chosen).
- Changing `AlignmentEngine.cursorWordIndex` semantics globally (Approach B was deferred to avoid rewriting the core engine contract and most of `tests/alignmentEngine.test.ts`).
- Changing `DebugDrawer`, `PrompterHud`, or `SpeechProvider`.

**Anti-Goals**
- Duplicating `minScore` or alignment matching logic inside React components.
- Leaving two competing highlights permanently on screen during normal reading.
- Breaking forward-only tracking (`allowBlockRestart: false`) or stale `finalText` suppression after `setCursor()` / `restartCurrentBlock()`.

## Constraints

- Follow `AGENTS.md`: pure `src/core/` (no DOM, `window`, or React), STT strictly inside `src/speech/`, TDD (`RED -> GREEN`), `npm run lint`, `npm run build`, and `npm test -- --run`.
- Reuse existing CSS custom properties in `src/styles/tokens.css` (`--accent-active-bg`, `--status-listening`).

## Approaches

| Approach | Summary | Tradeoff | Picked |
|---|---|---|---|
| **Visual Model 1** | Single box changes color (blue waiting → green recognized). | Minimal change, but focus stays on the already-spoken word. | No |
| **Visual Model 2** | Persistent green on last recognized + blue on next unread. | Clear confirmation, but two permanent highlights add visual noise. | No |
| **Visual Model 3** | Blue focus always marks next unread; just-recognized turns `read` with a brief green flash. | Eliminates ambiguity and leads the eye forward while speaking. | **Yes** |
| **Implementation A** | Keep `AlignmentEngine.cursorWordIndex` as last recognized anchor; allow confirming the pending current word; project `activeWordIndex` in `PrompterView`. | Small blast radius; keeps core engine contract intact; `DebugDrawer` still shows matched `cursorWordIndex`. | **Yes** |
| **Implementation B** | Change `AlignmentEngine.cursorWordIndex` semantics to always mean next unread word. | Single concept everywhere, but requires touching window/block/bounds logic and rewriting most of `alignmentEngine.test.ts`. | No |

## Design

### 1. Core Alignment (`src/core/alignmentEngine.ts`)
- Track `private pendingCurrentWord = true` (set back to `true` inside `setCursor()` and therefore also `restartCurrentBlock()`, and set to `false` on any successful voice confirmation/advance).
- In `processTranscript()`, accept a forward match when:
  - `bestForward.endIdx > this.cursorWordIndex`, **or**
  - `bestForward.endIdx === this.cursorWordIndex && this.pendingCurrentWord`
  and `bestForward.score >= this.config.minScore`.
- Keep `cursorWordIndex` equal to `bestForward.endIdx`, set `pendingCurrentWord = false`, and return `advanced: true`.
- Replaying the same transcript or stale `finalText` remains suppressed by `lastProcessedTranscript` and `ignoredFinalTokens`.

### 2. View Projection & Scroll (`src/components/PrompterView.tsx`)
- Keep `cursorWordIndex` as the engine anchor, and track `lastRecognizedWordIndex: number | null` (plus a monotonic flash counter or marker when needed to re-trigger the CSS flash on consecutive recognitions).
- Reset `lastRecognizedWordIndex` to `null` on:
  - Initial mount and script change.
  - `restartCurrentBlock()` (`R`).
  - Clicking a word (`handleWordClick`).
  - Manual scroll re-anchor (`ArrowUp` / `ArrowDown` / wheel).
  - Auto-scroll cursor updates (constant-speed fallback).
- On `processTranscript()` with `result.advanced === true`:
  - Set `lastRecognizedWordIndex = result.cursorWordIndex`.
  - Advance the visual cursor (`activeWordIndex`) to `result.cursorWordIndex + 1` (which equals `script.tokens.length` after the final word, so every token satisfies `token.index < activeWordIndex` → `'read'`).
- Word `data-state`:
  - `token.index < activeWordIndex` → `'read'`
  - `token.index === activeWordIndex` → `'active'`
  - `token.index > activeWordIndex` → `'upcoming'`
- Mark the last recognized word with a data attribute (e.g. `data-recognized-recent="true"`) while its brief green flash plays.
- Update smooth rAF scrolling to track `Math.min(activeWordIndex, script.tokens.length - 1)` when voice-following.

### 3. Styles (`src/styles/tokens.css`, `src/styles/app.css`)
- Add `--accent-recognized-bg: rgba(34, 197, 94, 0.28);` (matching `--status-listening: #22c55e`) in `src/styles/tokens.css`.
- Keep `.prompter-word[data-state='active']` on `--accent-active-bg` and `.prompter-word[data-state='read']` at `opacity: 0.35`.
- Add a ~700 ms `ease-out` keyframe flash from `--accent-recognized-bg` (higher opacity) fading cleanly back to transparent / `opacity: 0.35`.
- Under `@media (prefers-reduced-motion: reduce)`, disable the flash animation so words settle cleanly as `read`.

### 4. Tests
- `tests/alignmentEngine.test.ts`:
  - Speaking the initial word (`0`) confirms it (`advanced: true`, `cursorWordIndex: 0`), and repeating it does not re-emit `advanced: true`.
  - After `setCursor(i)` or `restartCurrentBlock()`, speaking word `i` confirms it (`advanced: true`, `cursorWordIndex: i`).
- `tests/prompterFlow.test.tsx`:
  - Update the existing expectation after `'segunda frase gancho'`: `word-6` (`gancho`) becomes `read` (with recent recognition attribute) and `word-7` (`ahora.`) becomes `active`.
  - Verify speaking word `0` moves `active` from `word-0` to `word-1` and marks `word-0` as `read`.
  - Verify speaking the last word marks all words `read` with no `active` word left.
  - Verify `R` / click / `ArrowDown` reset the highlight to pending on the targeted word (clearing recent recognition flash).

## Left to the Builder
- Exact CSS mechanism to re-trigger the ~700 ms keyframe cleanly without remounting `wordElementsRef` entries or introducing unnecessary timers.
- Exact `data-*` attribute name for the recent-recognition flash marker (keep it clean and testable).
