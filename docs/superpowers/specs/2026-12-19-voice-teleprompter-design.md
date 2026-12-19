# Voice Teleprompter (Spanish) — Design Document

**Date:** 2026-12-19  
**Status:** Approved

---

## 1. Intent & Why

Build a standalone, repository-agnostic **voice-following teleprompter** in Spanish that scrolls smoothly in real time as the speaker talks.

**Target context & workflow:**
- The speaker records with **OBS**, the **MacBook FaceTime HD webcam**, and either the MacBook screen or an external monitor.
- Scripts are written in plain text as short, punchy **hook-phrase blocks ("frases gancho")**, not long walls of prose.
- Because the speaker records multiple takes/repetitions, they internalize much of the script—frequently paraphrasing, skipping words, pausing to improvise, or restarting a block.
- The teleprompter runs in **Google Chrome on macOS** (typically positioned near the top of the MacBook screen right under the webcam to minimize gaze deviation).

**What success looks like:**
- The text advances smoothly and predictably with the speaker's voice in Spanish.
- When the speaker improvises or goes off-script, the teleprompter stays calm and waits instead of jumping erratically, then re-locks cleanly when they return to the script.
- Taking manual control (pausing, scrolling, restarting a block) is instantaneous and never ruins a take.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals (MVP)
- **Real-time Spanish voice tracking** in Chrome on macOS using Web Speech API (`es-ES`, `interimResults: true`) with transparent auto-reconnection when Chrome stops after silence.
- **Pluggable `SpeechProvider` architecture** so alternative engines (streaming cloud STT like Deepgram, or local `mlx-whisper` / `whisper.cpp`) can be added later without changing the alignment engine or UI.
- **Spanish-aware fuzzy alignment engine** that tolerates skipped words, paraphrases, and Spanish STT quirks (diacritics, punctuation, `b/v`, silent `h`, numbers) while avoiding jitter.
- **Smooth, camera-friendly reading UX**: high contrast on pure black background, dimmed already-read text, fixed top reading zone (near the webcam), adjustable font size & column width (narrow strip mode), horizontal mirror mode, and minimal auto-dimming chrome during recording.
- **Zero-friction manual fallback**: instant pause/resume, manual scroll with automatic voice re-anchoring, one-key restart of the current hook block, and optional constant-speed auto-scroll fallback.
- **Fast iteration workflow**: plain-text script editor (blank lines delimit hook blocks), `localStorage` autosave for script + display settings, and a toggleable Debug overlay to inspect live transcripts and alignment scores.

### Non-Goals (MVP)
- First-class iPad / Safari / Firefox voice recognition (deferred; Chrome desktop on macOS is the v1 target).
- Backend server, authentication, cloud storage, or paid STT API keys.
- OBS integration or built-in video/audio recording.
- Rich-text / WYSIWYG editing beyond plain text and paragraph blocks.

### Anti-Goals (Failure Modes to Prevent)
- **Jitter or erratic backward/forward jumps** when the speaker paraphrases or improvises.
- **Silent STT death** after pauses/silences without automatic recovery or clear status feedback.
- **Visual clutter** distracting the speaker or pulling eyes away from the webcam.
- **Heavy CPU/GPU load** competing with OBS during recording.

---

## 3. Constraints

- **Portable & standalone:** Self-contained codebase with minimal dependencies, ready to be moved into its own independent repository.
- **100% client-side SPA** for MVP (no backend process required to run).
- **Primary runtime:** Google Chrome on macOS (`webkitSpeechRecognition` / `SpeechRecognition`).
- **Primary language:** Spanish (`es-ES`), structured so locale (`es-419`, `en-US`, etc.) is configurable rather than hardcoded.

---

## 4. Approaches Considered

### Option A — 100% Client SPA + Web Speech API (Chrome) behind pluggable `SpeechProvider` *(Selected)*
- **How it works:** Lightweight client-side web app using Chrome's Web Speech API (`continuous: true`, `interimResults: true`) wrapped behind a `SpeechProvider` interface.
- **Tradeoffs:** Fastest interim latency (~100–200 ms), zero cost, zero setup, negligible CPU/GPU overhead alongside OBS, fastest path to validate alignment + UX. Requires internet, tied to Chrome/Edge desktop for v1, and requires auto-reconnect logic for Chrome's silence timeouts.

### Option B — Client SPA + Cloud Streaming STT via WebSocket (e.g., Deepgram Nova)
- **How it works:** Captures mic via `AudioWorklet` and streams PCM over WebSocket to a cloud STT API.
- **Tradeoffs:** Works across macOS and iPad/WebKit, strong Spanish accuracy, no silence drops. Introduces API cost, key/proxy management, and extra plumbing before validating the core UX.

### Option C — 100% Local / Offline (`mlx-whisper` / `whisper.cpp` daemon or WebGPU)
- **How it works:** Local transcription service on Mac (optionally serving an iPad UI over LAN) or in-browser WebGPU Whisper.
- **Tradeoffs:** Full privacy and offline support. Whisper is window-based rather than native token-streaming (harder to achieve jitter-free low-latency tracking) and competes for CPU/GPU/fans while OBS is recording.

### Why Option A Was Chosen
Prioritizing Chrome on Mac removes the iPad/WebKit blocker and lets us validate the hardest parts immediately—**the Spanish alignment algorithm and camera-facing UX**—with zero backend and zero OBS contention, while preserving a clean `SpeechProvider` boundary to plug in Option B or C later.

---

## 5. Architecture & Key Design Decisions

### 5.1 High-Level Pipeline

```text
[SpeechProvider] ──(interim/final text + status)──▶ [AlignmentEngine] ──(cursorWordIndex)──▶ [ScrollController / Prompter UI]
  ▲                                                        ▲                                         │
  │ (pluggable: WebSpeechProvider in v1;                   │ (manual scroll / click / 'R'           │
  │  Deepgram / LocalWhisper later)                        └────── re-anchors cursor ────────────────┘
```

### 5.2 Stack *(Builder/Agent Call)*
- **Vite + React + TypeScript** with plain CSS / CSS custom properties (no heavy UI framework).
- **Vitest** for unit-testing the pure TypeScript `SpanishNormalizer`, `ScriptParser`, and `AlignmentEngine`.

### 5.3 Speech Layer (`SpeechProvider`)
- Interface exposes: `start()`, `stop()`, `setLang(lang)`, `onTranscript(cb)` (delivers `{ finalText, interimText, timestamp }`), `onStatusChange(cb)` (`idle | listening | reconnecting | paused | error | unsupported`).
- `WebSpeechProvider`:
  - Uses `SpeechRecognition || webkitSpeechRecognition` with `continuous = true`, `interimResults = true`, `lang = 'es-ES'`.
  - **Auto-reconnect:** When Chrome fires `onend` unexpectedly while the user has not paused/stopped, transition to `reconnecting` and restart cleanly with short backoff (e.g., 150 ms, capped) so long pauses never silently kill tracking.
  - **Graceful degradation:** If the browser lacks Web Speech API or mic permission is denied, surface a clear non-intrusive banner and allow immediate fallback to constant-speed auto-scroll / manual scroll.

### 5.4 Script Parsing & Spanish Normalization
- **ScriptParser:** Splits plain text on blank lines (`\n\s*\n`) into `Block[]` (hook phrases / paragraphs) and flattens words into `WordToken[]`, each storing:
  - `index` (global word index), `blockIndex`, `wordInBlockIndex`
  - `raw` (original display text with punctuation)
  - `normalized` (lowercased, NFD diacritics stripped, punctuation stripped)
  - `phonetic` (Spanish STT equivalences: `v→b`, leading `h` removed, `y/ll` or `c/z/s` light normalization where safe)
  - `isStopword` (common Spanish function words like `de`, `la`, `el`, `que`, `y`, `en`, `a`, `los`, `las`, `por`, `para`, `con`, `un`, `una`)
- **Basic number normalization:** Map common Spanish number words (`cero`..`veinte`, tens, `cien`, `mil`) ↔ digits so `"3 pasos"` matches `"tres pasos"`.

### 5.5 Alignment Engine (`AlignmentEngine`)
Pure, deterministic state machine consuming incremental transcripts and emitting `cursorWordIndex`:
- **Input window:** Extracts the trailing `K` normalized tokens (e.g., last 4–6 words) from the combined rolling transcript stream (handling Web Speech API interim revisions without double-counting).
- **Search window:** Asymmetric forward-only window `[cursor, cursor + 25]` words by default.
  - *Deferred commitment call:* **Forward-only by default** to guarantee zero accidental backward jumps during takes. The engine accepts an `allowBlockRestart?: boolean` option (default `false`) that can later enable strict-threshold matching against the start of the current `Block` if the speaker wants automatic detection of repeated takes.
- **Scoring:**
  - Compare the spoken tail against candidate positions in the window using fuzzy token match (normalized Levenshtein distance ≤ 0.25 on `normalized`/`phonetic`).
  - Content words carry full weight (e.g. `1.0`); stopwords carry reduced weight (e.g. `0.25`) so a stray `"de"` or `"que"` never triggers a jump.
  - Apply a small distance penalty favoring closer forward positions over distant ones.
- **Stability & anti-jitter rules:**
  - **Hold on improvisation:** If the best candidate score is below threshold, do **not** move `cursorWordIndex` (status reflects `listening` / waiting).
  - **Long-jump guard:** Advances larger than ~8 words require stronger evidence (at least 2–3 matching content tokens or confirmation across consecutive ticks) before committing.
- **Manual re-anchoring:** `setCursor(wordIndex)` resets the rolling transcript anchor so voice tracking immediately resumes from the user's chosen word/block.

### 5.6 Recording UX & Controls
- **Two modes:**
  1. **Editor View:** Clean plain-text textarea with block count/word count, autosaved to `localStorage`, and a prominent **Start Prompter** button (also `Cmd/Ctrl + Enter`).
  2. **Prompter View:**
     - Pure black background (`#000000`), high-contrast white text (`#FFFFFF` / `#F5F5F5`).
     - Already-read words dimmed (~35% opacity); active word/line highlighted subtly; upcoming text crisp.
     - Fixed **reading zone** in the upper third (~25–30% from top) with a subtle left-edge marker (`▶`) to keep eyes near the MacBook webcam.
     - Smooth scroll controller (`requestAnimationFrame` interpolation) keeping the active word anchored in the reading zone without jerky snaps.
     - Top HUD bar auto-dims to low opacity while actively listening and reveals on mouse hover.
- **Quick Controls & Keyboard Shortcuts:**
  - `Space`: Toggle voice tracking pause/resume.
  - `S`: Toggle constant-speed auto-scroll fallback (with adjustable speed slider / `[` `]` or `Shift+↑/↓`).
  - `↑` / `↓` or mouse wheel: Manual scroll; immediately re-anchors `cursorWordIndex` to the word in the reading zone.
  - `R`: Jump back to the start of the current hook block (for fast retakes).
  - Click any word: Jump cursor to that word immediately.
  - `M`: Toggle horizontal mirror mode (`scaleX(-1)`).
  - `+` / `-`: Adjust font size; slider/preset for **column width** (narrow webcam-strip vs wide).
  - `D`: Toggle compact **Debug panel** (live interim/final transcript, normalized tail, best candidate score, current word/block index, STT status).
  - `Esc`: Return to Editor View.
- **Persistence:** Script text and display settings (font size, column width, line height, mirror mode, auto-scroll speed) persist in `localStorage`.

---

## 6. What's Left to the Builder

- Exact CSS visual polish, typography choice (clean sans-serif optimized for screen reading), and animation/lerp tuning.
- Exact Spanish stopword list, fuzzy scoring weights, and threshold values—validated via unit tests with realistic Spanish transcripts (exact read, skipped words, paraphrases, 15-second improvisation, and repeated phrases).
- Compact keyboard-shortcut help popover/hint so controls are discoverable without cluttering the recording view.
