# Script Timeline & Pacing Guide Design

**Date:** 2027-01-02
**Branch:** `alfupe/feat-uni-video-script`
**Size:** Medium project

## Intent & Why

When recording a timed presentation or university pitch video (e.g., a 2:40–2:50 Hyperframes video where camera openings/closings and animated screen demos must hit target timestamps), reading plain text in Voice Teleprompter forces the speaker to guess their pace and manually strip visual storyboard cues (`[Pastilla: ...]`, `[Salto a M02]`, etc.) before pasting.

Adding a **two-layer script format** (spoken text + timeline/production cues) lets the speaker keep **voice-driven scrolling** while seeing a **running recording clock**, **section time targets**, **non-spoken visual cues**, and a **vertical pacing timeline** showing where they should be right now versus where they actually are.

Equally important: because this is a custom lightweight format, the repository must make it effortless for **any user's AI agent** to convert an existing Google Doc, storyboard, or draft into this format.

## Goals, Non-Goals & Anti-Goals

**Goals**
- Support an optional, human-readable **annotated Markdown** format directly in the existing editor and `.txt`/`.md` drag-and-drop import (zero backend, zero OAuth, 100% client-side).
- Separate scripts into two explicit data layers inside `src/core/`:
  1. **Spoken layer:** `blocks` and `tokens` aligned by `AlignmentEngine`.
  2. **Timeline & production layer:** `sections` (title, optional mode/meta, start/end timestamps, cues) and per-block non-spoken visual cues (`>`).
- Keep **voice-driven scrolling** as primary: the clock and vertical timeline **guide** the speaker without hijacking scroll when pausing to breathe or take a beat.
- Display in `PrompterView` (only when the script has at least one valid timed section):
  - A **running clock** (`MM:SS / MM:SS`) in the HUD that starts immediately when entering the prompter, **keeps running when speech listening is paused** (`Espacio`), and can be reset to `00:00` with a quick button (`↺`).
  - A **vertical timeline rail** on the left showing section timestamp markers scaled to total duration, a **clock marker** (ideal position now), a **voice position marker** (actual reading position), and a subtle pace delta (`En ritmo`, `+4 s` adelantado, `-6 s` atrasado).
  - Muted **section header cards** and **visual cues (`>`)** inline above their spoken blocks so the speaker recognizes camera changes and visual events without reading them aloud.
  - Clicking a section marker on the timeline rail jumps to that section's first spoken word and syncs the elapsed clock to that section's `startSec` (call made to make single-section rehearsal practical).
- Remain **100% backward-compatible** with plain-text scripts that contain no timed headers (no timeline rail, no clock, identical alignment behavior).
- Publish `docs/script-format.md` linked from `README.md` (and `AGENTS.md` Reference Docs), including exact syntax rules, edge cases, examples, and a copy-pasteable conversion prompt for AI agents.
- Show section count and total duration in `EditorView` live stats when timed sections are present, plus a subtle link/access to the format guide.

**Non-Goals**
- Direct Google Docs URL fetching / OAuth / Drive API integration inside the web app.
- Clock-driven automatic scrolling mode that overrides voice alignment (the existing constant-speed `Auto-scroll` fallback remains available as today).
- In-app timeline visual editor (dragging markers, editing timestamps in a GUI form).
- Modifying `AlignmentEngine` matching heuristics or `SpeechProvider` contracts.

**Anti-Goals**
- Feeding section headers or visual cues (`>`) into `AlignmentEngine` or word tokens.
- Requiring users to maintain a separate JSON file just to fix a word or tweak 3 seconds before a take.
- Adding a backend, database, external runtime dependencies, or UI frameworks.
- Changing how existing plain-text scripts behave (e.g., stripping `>` lines from scripts that contain no timed section headers).

## Constraints

- Follow `AGENTS.md`:
  - `src/core/` must remain pure TypeScript (zero DOM, `window`, or React dependencies).
  - Keep all `SpeechRecognition` / `webkitSpeechRecognition` code strictly inside `src/speech/`.
  - Default to `es-ES`, zero hardcoded UI frameworks, use existing CSS custom properties (`src/styles/tokens.css`).
  - Use `Map` / `Set` over plain objects for any dynamic word/token lookups.
  - TDD workflow (`RED -> GREEN`), verified with `npm run lint`, `npm test -- --run`, and `npm run build`.
- Keep the existing `mirror` mode readable and visually consistent with the timeline rail (see §3).
- Respect `prefers-reduced-motion: reduce` for any timeline marker transitions.

## Approaches

| Approach | Summary | Tradeoff | Picked |
|---|---|---|---|
| **1. Annotated Markdown in editor** | Extend existing editor + `.txt`/`.md` drag-and-drop with `## [MM:SS]` / `## [MM:SS-MM:SS]` section headers and `>` visual cue lines parsed purely in `src/core/`. | 100% local, zero new import screen, backward-compatible, easy to edit live before a take, easy for AI agents to generate. Requires pasting/exporting from Google Docs instead of URL sync. | **Yes** |
| **2. Separate structured JSON file** | Import a `.json` file with explicit `{ sections: [...] }`. | Zero parsing ambiguity, but painful to edit live when tweaking a line or timing between takes. | No |
| **3. Direct Google Docs API / URL import** | Fetch and parse Google Docs URLs directly in the app. | One-click link import, but requires backend/OAuth/API setup that violates the 100% client-side architecture and slows delivery. | No |

**Why Approach 1:** Matches the user's need to go from a Google Doc storyboard to a timed recording quickly while preserving the repository's zero-backend, plain-text-first architecture.

## Design

### 1. Annotated Markdown Format (`docs/script-format.md`)

A script enters timeline mode when it contains **at least one valid timed section header**.

#### Section Headers
- Matches lines starting with `##` or `###` followed by a bracketed timestamp or range:
  - Range form: `## [0:00-0:25] Apertura · A cámara`
  - Start-only form: `## [0:45] Demo 1: Farmacia · Voz en off`
- Regex shape (trimmed line): `^#{2,3}\s*\[(\d{1,2}:\d{2})(?:\s*[-–]\s*(\d{1,2}:\d{2}))?\]\s*(.*)$`
  - Seconds must be `00`–`59`; malformed timestamps (e.g., `[1:99]`) are not treated as section headers.
  - Accepts ASCII hyphen `-` and en-dash `–`.
  - Remainder text after `]` splits on the first `·`: left side is `title`, optional right side is `meta` (e.g., `A cámara`, `Voz en off`). If remainder is empty, default `title` to `Sección N`.
- Section duration resolution:
  - If `endSec` is explicitly provided and `endSec > startSec`, use it.
  - Otherwise, if a subsequent section exists with `next.startSec > current.startSec`, set `endSec = next.startSec`.
  - For a final section without explicit `endSec`:
    - If it has spoken words, estimate duration from word count at `150` words/min (`Math.max(5, Math.ceil((wordCount / 150) * 60))`), setting `isEstimatedEnd: true`.
    - If it is marker-only (zero spoken words, e.g., `## [2:42] Placa final`), set `endSec = startSec` so it anchors the end of the preceding section and sets total timeline duration to at least `startSec`.
- Invalid / out-of-order timestamps:
  - If a section has `startSec < previous.startSec`, clamp its effective display start to `previous.startSec`? Better (builder's call unless flagged): document in `docs/script-format.md` that timestamps must be strictly ascending; in the parser, preserve file order, ensure `totalDurationSec = Math.max(all startSec/endSec)`.

#### Non-Spoken Visual Cues
- In timeline mode, any line whose trimmed text starts with `>` is a **cue** (leading `>` and optional single space stripped).
- A `>` cue line terminates (flushes) any currently accumulating spoken paragraph, so a mid-paragraph cue without surrounding blank lines cleanly splits the spoken text into two `ScriptBlock`s and stays anchored directly above the lines it annotates. *(Spec review call)*
- Cues are attached to the **next spoken `ScriptBlock`** in the current section (or, if no spoken block follows before the next section header/EOF, appended to the section's `cues` array).
- Cues are **never** tokenized into `WordToken[]` and **never** passed to `AlignmentEngine`.
- In plain-text mode (zero valid timed headers in the script), `>` lines remain ordinary text so existing scripts are unaffected.

#### Pre-Header Spoken Text
- Any spoken paragraphs appearing before the first timed section header remain normal `ScriptBlock`s and `WordToken`s with `sectionIndex: null` (never silently dropped).

### 2. Core Data Structures & Pure Modules (`src/core/`)

#### Types (`src/core/types.ts`)
- Extend `ScriptBlock`:
  - `sectionIndex: number | null`
  - `cues: string[]`
- Add `ScriptSection`:
  ```ts
  export interface ScriptSection {
    index: number;
    title: string;
    meta: string | null;
    startSec: number;
    endSec: number;
    isEstimatedEnd: boolean;
    startBlockIndex: number | null;
    endBlockIndex: number | null;
    startWordIndex: number | null;
    endWordIndex: number | null;
    cues: string[];
  }
  ```
- Add `ScriptTimeline`:
  ```ts
  export interface ScriptTimeline {
    totalDurationSec: number;
    sections: ScriptSection[];
  }
  ```
- Extend `ParsedScript`:
  - `timeline: ScriptTimeline | null`

#### Parser (`src/core/scriptParser.ts`)
- Keep `parseScript(rawText: string): ParsedScript` as the single entry point so all existing callers continue working without API breakage.
- Two-pass parse:
  1. Scan lines to detect whether any valid timed section header exists.
  2. If none exists, run the existing blank-line paragraph tokenization path with `sectionIndex: null`, `cues: []`, and `timeline: null`.
  3. If at least one exists, walk line-by-line collecting sections, cues (`>`), and blank-line-delimited spoken blocks; tokenize only spoken block text; compute section ranges, word/block spans, and `totalDurationSec`.

#### Pure Timeline Helpers (`src/core/timeline.ts`)
- `DEFAULT_READING_WPM = 150`
- `PACE_TOLERANCE_SEC = 3`
- `formatTimestamp(seconds: number): string` — formats clamped non-negative integer seconds as `M:SS` (e.g., `0:00`, `2:45`, `12:05`).
- `computeTimelineState(timeline, elapsedSec, currentWordIndex)` returning:
  - `elapsedSec`, `totalDurationSec`
  - `expectedProgress` (`0..1`): `clamp01(elapsedSec / totalDurationSec)` (returns `0` when `totalDurationSec === 0`)
  - `expectedSectionIndex`: index of section containing `elapsedSec` (clamped to first/last)
  - `actualSectionIndex`: `number | null` — index of section containing `currentWordIndex` (fallback to nearest prior spoken section; `null` if still in pre-header text)
  - `expectedSecAtCurrentWord`: `number | null` — linear interpolation of `currentWordIndex` within its section's `[startSec, endSec]` (`null` while in pre-header text with `sectionIndex: null`, so pace isn't fabricated before the first timed section) *(Spec review call)*
  - `actualProgress` (`0..1`): time-mapped position `expectedSecAtCurrentWord / totalDurationSec` (clamped to `[0, 1]`, or `0` when `expectedSecAtCurrentWord === null`). Mapping both markers to the **same time axis** ensures they match section tick positions and visually overlap whenever `deltaSec === 0`, even when speaking density varies across sections. *(Spec review call)*
  - `deltaSec`: `number | null` — `Math.round(expectedSecAtCurrentWord - elapsedSec)` (positive = ahead of schedule, negative = behind schedule; `null` when `expectedSecAtCurrentWord === null`)
  - `paceStatus`: `'on-pace' | 'ahead' | 'behind' | null` based on `Math.abs(deltaSec) <= PACE_TOLERANCE_SEC` (`null` when `deltaSec === null`)

### 3. Prompter UI & Clock Behavior

#### Clock (`src/components/PrompterView.tsx`, `src/components/PrompterHud.tsx`)
- Only active/visible when `script.timeline !== null`.
- Starts at `0` seconds when `PrompterView` mounts (when the user clicks *Iniciar Prompter*).
- Driven by a monotonic `performance.now()` baseline so pausing/throttling `rAF` cannot lose real wall time.
- **Keeps running when listening is paused (`Espacio`)** or during `Auto-scroll` / manual scrolling (explicit user requirement).
- Reset button (`↺`) in `PrompterHud` resets elapsed time to `0:00` without resetting or stopping the mic (user stays in the take flow).
- When `script` changes, reset elapsed time to `0`.
- HUD clock display: `MM:SS / MM:SS` plus a compact pace label (`En ritmo`, `+4 s`, `-6 s`; hidden while `paceStatus === null` in pre-header text) using semantic colors (neutral/green on pace, cyan/amber when ahead/behind).
- **Full opacity while listening:** today `PrompterHud` applies `opacity: 0.18` to the whole `<header>` when `data-dimmed="true"`. Because children cannot override a parent's opacity, the clock and pace readout (plus the reset button) must live outside the dimmed opacity layer (e.g., splitting the HUD into a dimming controls group and an always-visible clock badge) so they remain crisp while recording. *(Spec review call)*
- When the clock exceeds `totalDurationSec`, keep counting upward (e.g., `2:52 / 2:45`) and clamp timeline marker progress at `100%` so the speaker immediately sees overrun.

#### Vertical Timeline Rail (`src/components/TimelineRail.tsx`)
- New focused component rendered on the left edge of `PrompterView` **only when `script.timeline !== null`**.
- Displays:
  - Vertical track spanning the viewport height below the HUD.
  - Tick marks + `M:SS` labels positioned proportionally by `section.startSec / totalDurationSec` (plus the final end time if not already labeled).
  - Highlighted active **expected** (clock) marker and **actual** (voice cursor) marker so the speaker can see at a glance whether they are ahead, on pace, or behind.
  - Clicking a section tick jumps `AlignmentEngine` cursor & scroll to that section's `startWordIndex` (if spoken words exist) and sets the clock baseline to `section.startSec`.
- Mirror mode compatibility: keep the timeline rail outside the horizontally mirrored text transform (or mirror only the spoken content container — inspect existing CSS `data-mirror="true"` rule during implementation so timestamps remain legible).

#### Inline Section Headers & Cues (`src/components/PrompterView.tsx`)
- Before the first spoken block of each section, render a muted section header card inside `.prompter-content` showing `start–end · title` and optional `meta` badge (e.g., `A cámara` / `Voz en off`).
- Because inline headers and `>` cues sit inside `.prompter-content` alongside the script text, they **flip together with the text in `mirror` mode** (readable in a beam-splitter glass), while `TimelineRail` and the HUD clock sit outside `.prompter-content` and stay un-flipped (matching existing `PrompterHud` behavior). *(Spec review call)*
- Before a spoken block that has `block.cues.length > 0`, render compact muted cue lines (`> ...`).
- If a section has trailing cues or is marker-only (e.g., `[2:42] Placa final`), render its header card (and cues) at the bottom of the script so the speaker sees the ending cue.
- Neither headers nor cues receive `data-testid="word-*"` or participate in voice highlighting.

#### Keyboard Shortcuts
- Do **not** steal existing shortcuts (`Espacio`, `R`, `S`, `↑`, `↓`, `+`, `-`, `M`, `D`, `?`, `Esc`).
- Any new shortcut for resetting the clock is optional and not required for v1; the HUD `↺` button covers resetting cleanly.

### 4. Editor & Agent Discoverability

- **`EditorView` live stats:**
  - When `parsed.timeline` is present, show section count and total duration alongside words (e.g., `6 secciones · 2:45 · 342 palabras`).
  - Add a subtle inline link/button (*Formato de tiempos*) pointing to `docs/script-format.md` on GitHub (or opening the canonical doc URL) since a relative path inside the built SPA does not resolve to the repo markdown file.
- **`docs/script-format.md`:**
  - Clear, concise Spanish guide explaining:
    1. Quick-start annotated Markdown syntax (`## [0:00-0:25] Título · Modo`, start-only `## [0:45]`, `>` cues, blank-line paragraphs).
    2. Complete parsing rules & edge cases (backward compatibility, trailing marker-only sections, estimated duration for last section, invalid timestamps, ascending order).
    3. A minimal example and a realistic multi-section video pitch example (generic/anonymized, no personal data committed).
    4. A ready-to-copy **Prompt para tu agente** block instructing an AI agent to transform any Google Doc, storyboard table, or draft into the exact format (preserving spoken words, deriving/keeping timestamps, moving stage directions into `>` lines, and removing non-spoken metadata).
- **`README.md`:**
  - Add a short subsection under *Funcionalidad básica* covering timed scripts & the vertical timeline, linking to [`docs/script-format.md`](docs/script-format.md).
- **`AGENTS.md`:**
  - Add `docs/script-format.md` to *Reference Docs (Load On Demand)*.

### 5. Testing Strategy (TDD)

- `tests/scriptParser.test.ts`:
  - Plain text without timed headers yields `timeline: null` and keeps `>` lines as spoken text.
  - Parses explicit ranges (`[0:00-0:25]`) and start-only headers (`[0:45]`), including en-dash `–` and `###`.
  - Extracts `title` and optional `meta` separated by `·`.
  - Excludes `>` cue lines from `tokens` and attaches them to the right `ScriptBlock` / `ScriptSection`.
  - Mid-paragraph `>` cue line (no surrounding blank lines) splits the surrounding text into two `ScriptBlock`s and attaches the cue to the following block.
  - Trailing marker-only section (`## [2:42] Placa final`) closes previous section's `endSec` and sets `totalDurationSec`.
  - Final section without `endSec` estimates duration from word count at 150 wpm.
  - Pre-header spoken text is preserved with `sectionIndex: null`.
  - Invalid timestamps (e.g., `[1:99]`) are not treated as section headers.
- `tests/timeline.test.ts`:
  - `formatTimestamp` formatting and clamping.
  - `computeTimelineState`: on-pace, ahead (`+`), behind (`-`), tolerance boundaries (`±3s`), overrun (`elapsed > totalDuration`), marker-only sections, time-mapped `actualProgress` overlapping `expectedProgress` when `deltaSec === 0`, and `null` pace fields while in pre-header text (`sectionIndex: null`).
- `tests/prompterFlow.test.tsx`:
  - Plain script renders no timeline rail and no clock.
  - Timed script renders HUD clock, timeline rail ticks, inline section headers, and `>` cues without adding cues to `word-*` elements.
  - Clock keeps advancing when listening is paused (`Espacio`) and resets to `0:00` on clicking `↺`.
  - Clicking a timeline section tick jumps cursor/active word to that section and syncs elapsed time.
- `tests/editorView.test.tsx` (or existing editor test file):
  - Shows section count + formatted total duration when timed headers are present.

## Left to the Builder

- Exact CSS layout/spacing and responsive behavior of `TimelineRail` on narrower screens (e.g., hiding tick labels if crowded while preserving markers and click targets).
- Exact DOM structure to keep `TimelineRail` and the HUD clock/pace badge outside both the `opacity: 0.18` dimming container and `.prompter-content`'s `mirror` transform.
- Exact GitHub URL format (or repo link) used by the *Formato de tiempos* link in `EditorView` (derive from repo URL `https://github.com/yabbadabbadev/voice-teleprompter/blob/main/docs/script-format.md`).
- Handling out-of-order timestamps if a user types them accidentally (e.g., clamping or warning — keep it simple and deterministic, and document the chosen behavior in `docs/script-format.md`).
- Whether to trigger a `~100ms` or `~250ms` interval for updating the displayed clock state (separate from the 60fps scroll `rAF` loop to avoid unnecessary React re-renders).
