# Script Timeline & Pacing Guide Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an optional two-layer annotated Markdown script format (spoken text + timed sections and visual cues) with a running HUD clock, pace delta indicator, vertical timeline rail, inline cues, and an agent-friendly format guide.

**Architecture:** Extend `src/core/types.ts` and `src/core/scriptParser.ts` with a pure two-pass parser that enters timeline mode only when at least one valid `##`/`### [MM:SS]` header exists (leaving plain scripts untouched). Add pure pacing math in `src/core/timeline.ts`. Render a dedicated `TimelineRail` component and an always-visible HUD clock/pace readout in `PrompterView`, keeping voice alignment primary and never tokenizing headers or `>` cues.

**Tech Stack:** Vite 8 + React 19 + TypeScript 7 + plain CSS (custom properties, zero UI framework, zero backend) + Vitest 5 (`@vitest/browser-playwright`, `@yabbadabbadev/pepito/react`) + Oxlint.

**Spec:** `docs/superpowers/specs/2027-01-02-script-timeline-design.md`

## Global Constraints

- `src/core/` must remain pure TypeScript with zero DOM, `window`, or React dependencies.
- Keep all `SpeechRecognition` / `webkitSpeechRecognition` code strictly inside `src/speech/`.
- Spanish-first UI copy; default locale `es-ES`.
- Zero new runtime dependencies, backend, OAuth, or UI frameworks.
- Use `Map` / `Set` over plain objects for any dynamic word/token lookups.
- Keep all existing keyboard shortcuts intact (`Espacio`, `R`, `S`, `↑`, `↓`, `+`, `-`, `M`, `D`, `?`, `Esc`).
- Keep `tests/responsiveAccessibility.test.tsx` selectors `.prompter-hud` and `.prompter-hud button` valid.
- Respect `prefers-reduced-motion: reduce` for timeline marker transitions.
- TDD workflow (`RED -> GREEN`) and verify `npm run lint && npm test -- --run && npm run build`.

## Review Focus

- **Duplicate or out-of-order timestamps** (e.g., `## [1:00]` followed by `## [0:30]`): parser produces non-negative durations and `totalDurationSec >=` every section timestamp without `NaN` progress — pinned in Task 1 & Task 2.
- **Invalid timestamps or inverted ranges** (e.g., `## [1:99] Malformed` treated as plain text; `## [0:30-0:20]` falls back to next-section/word-estimate end instead of negative duration) — pinned in Task 1.
- **Section with `>` cues and no spoken words** (cues preserved on `section.cues` and rendered instead of dropped) — pinned in Task 1 & Task 5.
- **Clock overrun past `totalDurationSec`** (clock keeps counting up e.g. `2:52 / 2:45`, `expectedProgress` clamps to `1`, `paceStatus` reports `'behind'`) — pinned in Task 2 & Task 5.
- **Mirror mode and HUD dimming** (`TimelineRail` stays outside `.prompter-content` `scaleX(-1)`, inline headers/cues stay inside it, and `.hud-timeline-clock` stays at `opacity: 1` when `.prompter-hud[data-dimmed="true"]`) — pinned in Task 5.

---

### Task 1: Core types & annotated Markdown script parser

**Files:**
- Modify: `src/core/types.ts`
- Modify: `src/core/scriptParser.ts`
- Test: `tests/scriptParser.test.ts`

**Interfaces:**
- Consumes: `normalizeSpanishToken`, `toPhoneticKey`, `isSpanishStopword` from `src/core/spanishNormalizer.ts`
- Produces:
  - `ScriptBlock` extended with `sectionIndex: number | null` and `cues: string[]`
  - `ScriptSection` interface:
    `{ index: number; title: string; meta: string | null; startSec: number; endSec: number; isEstimatedEnd: boolean; startBlockIndex: number | null; endBlockIndex: number | null; startWordIndex: number | null; endWordIndex: number | null; cues: string[] }`
  - `ScriptTimeline` interface:
    `{ totalDurationSec: number; sections: ScriptSection[] }`
  - `ParsedScript` extended with `timeline: ScriptTimeline | null`
  - `parseScript(rawText: string): ParsedScript` (same entry point)
  - `DEFAULT_READING_WPM = 150` exported constant (used by parser & docs)

- [ ] **Step 1: Update existing empty-script assertion and write failing tests in `tests/scriptParser.test.ts`**

Update the empty-script assertion to expect `{ blocks: [], tokens: [], timeline: null }`, and add tests asserting:
1. Plain text without timed headers yields `timeline: null`, `sectionIndex: null`, `cues: []`, and keeps `> cita` lines as spoken tokens.
2. Explicit range headers (`## [0:00-0:25] Apertura · A cámara` and `### [0:25–0:45] Propuesta · Voz en off` with en-dash) populate `timeline.sections` with exact `title`, `meta`, `startSec`, `endSec`, `isEstimatedEnd: false`, and `totalDurationSec: 45`.
3. Empty title remainder (`## [0:10]`) defaults `title` to `'Sección 1'`.
4. Start-only headers (`## [0:45] Demo 1`) derive `endSec` from the next section's `startSec`, and a final section with spoken words and no `endSec` computes `endSec = startSec + Math.max(5, Math.ceil((wordCount / 150) * 60))` with `isEstimatedEnd: true`.
5. Trailing marker-only section (`## [2:42] Placa final` with no spoken words) sets previous section's `endSec = 162`, its own `startBlockIndex/endBlockIndex/startWordIndex/endWordIndex` to `null`, `endSec = 162`, and `totalDurationSec = 162`.
6. In timeline mode, `>` cue lines (leading `>` and single optional space stripped) are excluded from `tokens` and attached to the next spoken `ScriptBlock.cues`; a mid-paragraph `>` line with no blank lines around it flushes/splits the surrounding text into two `ScriptBlock`s and attaches to the following block; cues in a section with no following spoken block attach to `section.cues`.
7. Pre-header spoken text before the first timed section is preserved as normal `ScriptBlock`s and `WordToken`s with `sectionIndex: null`.
8. Invalid timestamps (`## [1:99] Malo`) are not treated as section headers (stay plain text); inverted ranges (`## [0:30-0:20] Invertido`) ignore the invalid explicit `endSec` and fall back to next-section start or word estimate; out-of-order sections (`## [1:00]` then `## [0:30]`) produce non-negative `endSec >= startSec` and `totalDurationSec >= 60`.

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test -- --run tests/scriptParser.test.ts`
Expected: FAIL (`timeline` missing on `ParsedScript`).

- [ ] **Step 3: Implement types in `src/core/types.ts` and two-pass parsing in `src/core/scriptParser.ts`**

- Export `ScriptSection`, `ScriptTimeline`, and extend `ScriptBlock` and `ParsedScript` in `src/core/types.ts`.
- Export `DEFAULT_READING_WPM = 150` from `src/core/scriptParser.ts`.
- Match header lines with `^#{2,3}\s*\[(\d{1,2}:\d{2})(?:\s*[-–]\s*(\d{1,2}:\d{2}))?\]\s*(.*)$`, rejecting seconds `>= 60`. Split remainder on first `·` into trimmed `title` and optional `meta` (default `title` to `` `Sección ${index + 1}` `` if empty).
- Pass 1 detects whether any line matches a valid timed header. If none, keep the existing blank-line path with `sectionIndex: null`, `cues: []`, `timeline: null`.
- Pass 2 walks lines (normalized via `split(/\r?\n/)`):
  - Blank line flushes pending spoken lines into a `ScriptBlock`.
  - Section header flushes pending spoken lines, attaches any buffered cues to the previous section's `cues`, and starts a new section.
  - `>` line flushes pending spoken lines (so mid-paragraph cues split blocks) and pushes the stripped cue text into `pendingCues`.
  - Other lines accumulate into pending spoken lines.
  - At EOF, flush pending spoken lines and attach remaining `pendingCues` to the current section's `cues`.
- Resolve section `endSec`: explicit `endSec > startSec` wins; else next section's `startSec` if `> current.startSec`; else if marker-only set `endSec = startSec`; else estimate using `DEFAULT_READING_WPM` (minimum `5` s, `isEstimatedEnd: true`). Compute `totalDurationSec = Math.max(0, ...sections.flatMap((s) => [s.startSec, s.endSec]))`.

- [ ] **Step 4: Run tests to verify pass**

Run: `npm test -- --run tests/scriptParser.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/types.ts src/core/scriptParser.ts tests/scriptParser.test.ts
git commit -m "feat(core): parse annotated markdown script timeline and cues"
```

---

### Task 2: Pure timeline pacing helpers

**Files:**
- Create: `src/core/timeline.ts`
- Test: `tests/timeline.test.ts`

**Interfaces:**
- Consumes: `ScriptTimeline`, `ScriptSection` from `src/core/types.ts`
- Produces:
  - `PACE_TOLERANCE_SEC = 3`
  - `PaceStatus = 'on-pace' | 'ahead' | 'behind'`
  - `TimelineState` interface:
    `{ elapsedSec: number; totalDurationSec: number; expectedProgress: number; actualProgress: number; expectedSectionIndex: number; actualSectionIndex: number | null; expectedSecAtCurrentWord: number | null; deltaSec: number | null; paceStatus: PaceStatus | null }`
  - `formatTimestamp(seconds: number): string`
  - `computeTimelineState(timeline: ScriptTimeline, elapsedSec: number, currentWordIndex: number): TimelineState`

- [ ] **Step 1: Write failing tests in `tests/timeline.test.ts`**

Test assertions:
1. `formatTimestamp` formats `0 -> '0:00'`, `9 -> '0:09'`, `65 -> '1:05'`, `165 -> '2:45'`, `725 -> '12:05'`, clamps negative values (`-5 -> '0:00'`), and floors fractional seconds (`59.9 -> '0:59'`).
2. `computeTimelineState` with a 3-section timeline `[0-20] (words 0..10, 11 words)`, `[20-60] (words 11..20, 10 words)`, `[60-60] marker-only`:
   - On-pace at `elapsedSec: 10`, `currentWordIndex: 5`: using `ratio = wordCount <= 1 ? 0 : (word - startWord) / (wordCount - 1)`, `5 / 10 = 0.5` → `expectedSecAtCurrentWord === 10`, `deltaSec === 0`, `paceStatus: 'on-pace'`, and `actualProgress === expectedProgress`.
   - Ahead by `> 3s`: `deltaSec > 3`, `paceStatus: 'ahead'`.
   - Behind by `> 3s`: `deltaSec < -3`, `paceStatus: 'behind'`.
   - Tolerance boundaries: `deltaSec === 3` and `deltaSec === -3` both return `'on-pace'`.
   - Overrun (`elapsedSec: 70`, `totalDurationSec: 60`): `expectedProgress === 1`, `elapsedSec === 70`, `paceStatus === 'behind'`.
   - Pre-header word (word index before first section's `startWordIndex`): `actualSectionIndex: null`, `expectedSecAtCurrentWord: null`, `actualProgress: 0`, `deltaSec: null`, `paceStatus: null`.
   - Marker-only section and zero-duration timeline (`totalDurationSec: 0`): never returns `NaN`.
   - Out-of-order timestamps (`[60-60]`, `[30-45]`): `expectedSectionIndex` still selects deterministically without throwing or returning `NaN`.

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test -- --run tests/timeline.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/core/timeline.ts`**

- Export `PACE_TOLERANCE_SEC = 3`, `PaceStatus`, `TimelineState`, `formatTimestamp`, and `computeTimelineState`.
- Clamp `elapsedSec` with `Math.max(0, elapsedSec)` and progress values to `[0, 1]`.
- Linearly map `currentWordIndex` inside its spoken section using `wordCount <= 1 ? 0 : (clampedWord - section.startWordIndex) / (wordCount - 1)` so entering a section starts at `startSec` and finishing it reaches `endSec`.
- Map `actualProgress` onto the **same time axis** (`expectedSecAtCurrentWord / totalDurationSec`), returning `0` when `expectedSecAtCurrentWord === null` or `totalDurationSec <= 0`.
- Compute `deltaSec = Math.round(expectedSecAtCurrentWord - safeElapsed)` and `paceStatus` from `Math.abs(deltaSec) <= PACE_TOLERANCE_SEC`.
- Zero DOM/React imports.

- [ ] **Step 4: Run tests to verify pass**

Run: `npm test -- --run tests/timeline.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/timeline.ts tests/timeline.test.ts
git commit -m "feat(core): add pure timeline formatting and pacing helpers"
```

---

### Task 3: Editor stats & format guide link

**Files:**
- Modify: `src/components/EditorView.tsx`
- Modify: `src/styles/app.css`
- Test: `tests/editorView.test.tsx`

**Interfaces:**
- Consumes: `parseScript` (`parsed.timeline`), `formatTimestamp` from `src/core/timeline.ts`
- Produces: Editor UI displaying section count + total duration when `parsed.timeline !== null`, and an external link *Formato de tiempos* to `https://github.com/yabbadabbadev/voice-teleprompter/blob/main/docs/script-format.md`.

- [ ] **Step 1: Write failing test in `tests/editorView.test.tsx`**

Add a test filling the editor with:
```md
## [0:00-0:25] Apertura · A cámara
Hola mundo aquí.

## [0:25-1:10] Cierre
Hasta pronto.
```
Assert:
- Stats show `2 secciones`, `1:10`, and `5 palabras`.
- A link named `/Formato de tiempos/i` is visible with `href="https://github.com/yabbadabbadev/voice-teleprompter/blob/main/docs/script-format.md"` and `target="_blank"` / `rel="noreferrer"`.
- Also verify plain text without headers does **not** show `sección` / `secciones`.

- [ ] **Step 2: Run test to verify failure**

Run: `npm test -- --run tests/editorView.test.tsx`
Expected: FAIL (`2 secciones` and `Formato de tiempos` not found).

- [ ] **Step 3: Update `src/components/EditorView.tsx` and `src/styles/app.css`**

- Render `sectionCount` (`1 sección` / `N secciones`) and `formatTimestamp(parsed.timeline.totalDurationSec)` inside `#script-editor-stats` only when `parsed.timeline !== null`.
- Add a subtle anchor `<a className="editor-format-link" href="https://github.com/yabbadabbadev/voice-teleprompter/blob/main/docs/script-format.md" target="_blank" rel="noreferrer">Formato de tiempos</a>` next to *Cargar archivo* in `.editor-label-row` (styled to match existing subtle controls with proper focus ring and `--target-size` compliance).

- [ ] **Step 4: Run test to verify pass**

Run: `npm test -- --run tests/editorView.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/EditorView.tsx src/styles/app.css tests/editorView.test.tsx
git commit -m "feat(editor): show timeline stats and format guide link"
```

---

### Task 4: Vertical `TimelineRail` component & always-visible HUD clock

**Files:**
- Create: `src/components/TimelineRail.tsx`
- Modify: `src/components/PrompterHud.tsx`
- Modify: `src/styles/app.css`

**Interfaces:**
- Consumes: `ScriptTimeline` (`src/core/types.ts`), `TimelineState`, `formatTimestamp` (`src/core/timeline.ts`)
- Produces:
  - `TimelineRail` component with props:
    `{ timeline: ScriptTimeline; state: TimelineState; onSelectSection: (sectionIndex: number) => void }`
  - `PrompterHud` extended with optional props:
    `timelineState?: TimelineState | null; onResetClock?: () => void;`
  - Exact `data-testid` / class hooks:
    - `.timeline-rail` (`data-testid="timeline-rail"`)
    - Section tick buttons: `data-testid="timeline-tick-${section.index}"`
    - Expected (clock) marker: `data-testid="timeline-expected-marker"`
    - Actual (voice) marker: `data-testid="timeline-actual-marker"`
    - HUD clock container: `.hud-timeline-clock` (`data-testid="hud-timeline-clock"`), clock value `data-testid="hud-clock-value"`, pace badge `data-testid="hud-pace-badge"`, reset button `aria-label="Reiniciar reloj"` (`↺`).

- [ ] **Step 1: Create `src/components/TimelineRail.tsx`**

- Render `<aside className="timeline-rail" data-testid="timeline-rail" aria-label="Línea de tiempo del guion">` with a proportional vertical track:
  - One button tick per section at `top: ${pct}%` (`startSec / totalDurationSec * 100`, `0%` if `totalDurationSec === 0`), displaying `formatTimestamp(section.startSec)`, `title` with `${range} · ${section.title}`, `aria-label` in Spanish (`Ir a ${section.title} (${formatTimestamp(section.startSec)})`), and `data-active-expected` / `data-active-actual` attributes.
  - Expected clock marker (`●`) positioned at `state.expectedProgress * 100%`.
  - Actual voice marker positioned at `state.actualProgress * 100%` (rendered when `state.expectedSecAtCurrentWord !== null`).
  - Final end-time label at `100%` if the last section's `endSec > lastSection.startSec`.
  - Clicking a tick calls `onSelectSection(section.index)`.

- [ ] **Step 2: Extend `src/components/PrompterHud.tsx`**

- Keep `<header className="prompter-hud" data-dimmed={shouldDim ? 'true' : 'false'}>` so existing tests querying `.prompter-hud` and `.prompter-hud button` stay valid.
- When `timelineState` is non-null, render `.hud-timeline-clock` inside `.prompter-hud` (as a sibling of `.hud-group-playback` and `.hud-group-display`, **not** inside either `.hud-group`):
  - Elapsed / total: `` `${formatTimestamp(timelineState.elapsedSec)} / ${formatTimestamp(timelineState.totalDurationSec)}` `` (`tabular-nums`).
  - Pace badge (only when `timelineState.paceStatus !== null && timelineState.deltaSec !== null`):
    - `'on-pace'` → `'En ritmo'`
    - `'ahead'` → `` `+${timelineState.deltaSec} s` ``
    - `'behind'` → `` `${timelineState.deltaSec} s` ``
  - Reset button `↺` with `aria-label="Reiniciar reloj"` and `title="Reiniciar reloj (0:00)"` calling `onResetClock`.

- [ ] **Step 3: Style `TimelineRail` and non-dimmed `.hud-timeline-clock` in `src/styles/app.css`**

- Change `.prompter-hud[data-dimmed='true'] { opacity: var(--hud-dim-opacity); }` to dim **only** `.hud-group` children (and optionally soften HUD background slightly):
  - `.prompter-hud[data-dimmed='true'] > .hud-group { opacity: var(--hud-dim-opacity); transition: opacity 0.25s ease; }`
  - `.prompter-hud[data-dimmed='true']:hover > .hud-group, .prompter-hud[data-dimmed='true']:focus-within > .hud-group { opacity: 1; }`
  - `.hud-timeline-clock` always stays at `opacity: 1`!
- Style `.timeline-rail` as a fixed left rail below the HUD (`top: calc(4.5rem + env(safe-area-inset-top, 0px))`, `bottom: max(20px, env(safe-area-inset-bottom, 0px))`, outside `.prompter-content` so `mirror` mode never flips it), using existing tokens (`--border-subtle`, `--accent-primary`, `--status-listening`, `--status-reconnecting`, `--font-mono`, `--target-size`).
- Shift `.prompter-reading-zone` and `.prompter-content` left padding smoothly via a modifier class `.prompter-canvas[data-has-timeline='true']` so the rail never overlaps text or the reading marker `▶`.
- On narrow viewports (`@media (max-width: 640px)`), hide tick text labels while keeping markers and clickable areas accessible.
- Disable marker transition animations under `@media (prefers-reduced-motion: reduce)`.
- Style inline `.prompter-section-header` and `.prompter-cue` inside `.prompter-content` in muted secondary colors (clearly distinct from bright white spoken text).

- [ ] **Step 4: Run typecheck/lint**

Run: `npm run lint && npm run build`
Expected: PASS (no errors or warnings).

- [ ] **Step 5: Commit**

```bash
git add src/components/TimelineRail.tsx src/components/PrompterHud.tsx src/styles/app.css
git commit -m "feat(ui): add TimelineRail component and always-visible HUD clock"
```

---

### Task 5: Wire clock, timeline rail, inline headers & cues into `PrompterView`

**Files:**
- Modify: `src/components/PrompterView.tsx`
- Test: `tests/prompterFlow.test.tsx`

**Interfaces:**
- Consumes: `computeTimelineState`, `formatTimestamp` (`src/core/timeline.ts`), `TimelineRail` (`src/components/TimelineRail.tsx`), `PrompterHud` extended props
- Produces: Complete end-to-end timed prompter behavior in `PrompterView`.

- [ ] **Step 1: Write failing end-to-end tests in `tests/prompterFlow.test.tsx`**

Add tests using a fake clock (`vi.useFakeTimers()` where appropriate or real short waits — prefer verifying with `vi.useFakeTimers()`? Note Vitest **browser mode** runs in real Chromium where `userEvent` can interact strangely with fake timers if `Date.now`/`setInterval` are frozen, so either use short real-time `elapsed` assertions with `vi.spyOn(performance, 'now')` or test with `vi.waitFor` over `~1.1s`! Check which is cleaner: advancing `Date`/`performance.now` or waiting `1.1s` for one real tick — waiting `1.1s` in Chromium for a single real-clock test is rock-solid and flake-free!):
1. **Plain script has no timeline UI:** entering prompter with `'Hola mundo.'` renders neither `timeline-rail` nor `hud-timeline-clock`.
2. **Timed script renders clock, timeline rail, inline headers, and cues without tokenizing them:**
   - Script with `## [0:00-0:10] Apertura · A cámara`, `> Placa: DEMO`, spoken paragraph, and trailing marker-only `## [0:20] Placa final` + `> Fundido`.
   - Assert `timeline-rail` and `hud-timeline-clock` visible, inline header text visible, `Placa: DEMO` visible, `Placa final` and `Fundido` visible at the bottom, and total `[data-testid^="word-"]` count equals ONLY the spoken words.
3. **Clock keeps running when listening is paused (`Espacio`) and resets on `↺`:**
   - Record initial clock text, press `Space` to pause listening, wait ~1.2 s, confirm clock value increased past `'0:00'`, then click `Reiniciar reloj` and confirm clock resets to `'0:00'`.
4. **Clicking a timeline tick jumps cursor and syncs clock:**
   - Click `timeline-tick-1` (starting at `0:10`), assert first word of section 1 becomes `active`, and clock shows at least `0:10`.
5. **Mirror mode and dimmed HUD readability:**
   - Toggle mirror (`M`): assert `.timeline-rail` is NOT a descendant of `.prompter-content` (un-flipped), while `.prompter-section-header` and `.prompter-cue` ARE descendants of `.prompter-content` (flipped with the text).
   - Emit `listening` status: assert `.prompter-hud` has `data-dimmed="true"`, while computed `opacity` of `[data-testid="hud-timeline-clock"]` is `'1'` (note: avoid flakiness with the 250ms fade transition by checking immediately for the clock and confirming `.hud-timeline-clock` is not inside `.hud-group`).
6. **Pre-header text hides pace badge:**
   - Script starting with spoken text before `## [0:10] Inicio` shows `hud-clock-value` but does NOT render `hud-pace-badge` while active word is in pre-header text.

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test -- --run tests/prompterFlow.test.tsx`
Expected: FAIL (timeline rail and clock not yet rendered in `PrompterView`).

- [ ] **Step 3: Wire timeline state, clock, and inline headers/cues into `src/components/PrompterView.tsx`**

- Track `clockStartRef = useRef<number>(performance.now())` and `elapsedSec` state (reset when `script` changes).
- Run a `250ms` `window.setInterval` **only when `script.timeline !== null`** updating `elapsedSec = Math.max(0, (performance.now() - clockStartRef.current) / 1000)`. Do **not** pause this interval when `status === 'paused'` or `autoScrollActive` is true (explicit requirement: *"el reloj que siga"*).
- `handleResetClock`: set `clockStartRef.current = performance.now()` and `elapsedSec = 0`.
- `handleSelectSection(sectionIndex)`: find section; if `section.startWordIndex !== null`, call `setCursorAndSync(section.startWordIndex)` and `snapScrollToWord(section.startWordIndex)`; set `clockStartRef.current = performance.now() - section.startSec * 1000` and `elapsedSec = section.startSec`.
- Compute `timelineState = script.timeline ? computeTimelineState(script.timeline, elapsedSec, activeWordIndex) : null` (wait: clamp `activeWordIndex` to `script.tokens.length - 1` when script ends so finishing the last word stays on the final section instead of going out of range).
- Set `data-has-timeline={script.timeline ? 'true' : 'false'}` on `.prompter-canvas`.
- Pass `timelineState` and `onResetClock={handleResetClock}` to `PrompterHud`.
- Render `<TimelineRail>` as a direct child of `.prompter-canvas` (outside `.prompter-content`) when `script.timeline && timelineState`.
- Inside `.prompter-content`, render:
  - Inline `.prompter-section-header` card before the first block of each section (`block.index === section.startBlockIndex`).
  - Inline `.prompter-cue` lines right above each block that has `block.cues.length > 0`.
  - Any trailing `section.cues` at the end of a section (right after `section.endBlockIndex`), and marker-only sections (where `startBlockIndex === null`) in document order right after the preceding section's last spoken block (or at the top before the first block if leading, or at the bottom if trailing).
- Build a `Map<number, ScriptSection>` for section lookup by `startBlockIndex` / `endBlockIndex` (per `AGENTS.md`: prefer `Map`/`Set` over plain objects).

- [ ] **Step 4: Run tests to verify pass**

Run: `npm test -- --run tests/prompterFlow.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/PrompterView.tsx tests/prompterFlow.test.tsx
git commit -m "feat(prompter): integrate running clock, TimelineRail, and inline cues"
```

---

### Task 6: Agent-friendly format guide, docs & final verification

**Files:**
- Create: `docs/script-format.md`
- Modify: `README.md`
- Modify: `AGENTS.md`

**Interfaces:**
- Consumes: Finalized parser syntax from Task 1 (`##`/`### [MM:SS]` / `[MM:SS-MM:SS]`, `·` meta, `>` cues, `DEFAULT_READING_WPM = 150`).
- Produces: Complete human + AI-agent reference doc linked from `README.md`, `AGENTS.md`, and `EditorView`.

- [ ] **Step 1: Create `docs/script-format.md` (in Spanish)**

Include:
1. Quick summary: how two layers work (spoken text vs timeline & cues) and 100% backward compatibility.
2. Exact syntax rules:
   - Timed section headers (`##` or `###`, `[M:SS]` / `[MM:SS]` / `[MM:SS-MM:SS]` with `-` or `–`, seconds `00–59`, optional `· Modo/Etiqueta`).
   - Non-spoken visual cues (`>` lines, mid-paragraph split behavior, excluded from voice alignment).
   - Paragraph breaks (blank lines for hook blocks).
   - Edge cases: start-only headers, trailing marker-only closing section, estimated duration for final spoken section (`150 palabras/min`), pre-header spoken text, invalid timestamps, ascending order rule.
3. Two clean examples (generic, no personal/UOC data):
   - Minimal 2-section example.
   - Realistic multi-section video pitch example with camera/voiceover labels, visual cues, and a closing marker.
4. A copy-pasteable **`## Prompt para tu agente`** code block instructing any user's AI agent to convert a Google Doc, storyboard table, or raw draft into this exact format (keep spoken wording intact, convert section headers like `[0:45 · DEMO 1]` into `## [0:45] Demo 1`, move visual/stage notes to `>` lines, omit non-spoken meta tables/inventories, add a closing marker if the doc specifies total end time, and check timestamps are ascending).

- [ ] **Step 2: Link `docs/script-format.md` in `README.md` and `AGENTS.md`**

- In `README.md`, add a short item under *Funcionalidad básica* describing timed scripts, the running clock, and the vertical pacing timeline, linking to [`docs/script-format.md`](docs/script-format.md).
- In `AGENTS.md`, add `- **Timed Script Format (User & Agent Guide):** \`docs/script-format.md\`` under *Reference Docs (Load On Demand)*.

- [ ] **Step 3: Run full verification suite**

Run: `npm run lint && npm test -- --run && npm run build`
Expected: All lint checks pass, all Vitest browser-mode tests pass (including `responsiveAccessibility.test.tsx`), `tsc -b && vite build` succeeds cleanly.

- [ ] **Step 4: Commit**

```bash
git add docs/script-format.md README.md AGENTS.md docs/superpowers/specs/2027-01-02-script-timeline-design.md docs/superpowers/plans/2027-01-02-script-timeline.md
git commit -m "docs: add timed script format guide and agent conversion prompt"
```
