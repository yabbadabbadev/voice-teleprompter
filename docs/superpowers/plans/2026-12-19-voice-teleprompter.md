# Voice Teleprompter (Spanish) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone, 100% client-side Spanish voice-following teleprompter SPA for Chrome on macOS with a pluggable `SpeechProvider`, fuzzy Spanish alignment engine, smooth camera-friendly scroll UX, and instant manual fallback.

**Architecture:** A lightweight Vite + React + TypeScript SPA organized into four decoupled layers: `SpeechProvider` (`WebSpeechProvider` for Chrome Web Speech API with auto-reconnect), a pure deterministic `AlignmentEngine` paired with `SpanishNormalizer` and `ScriptParser`, `localStorage` persistence, and a minimal two-mode React UI (`EditorView` + `PrompterView` with `PrompterHud` and `DebugDrawer`).

**Tech Stack:** Vite, React 19, TypeScript, plain CSS with custom properties, Vitest, `@testing-library/react`, `jsdom`.

**Spec:** `docs/superpowers/specs/2026-12-19-voice-teleprompter-design.md`

## Global Constraints

- 100% client-side SPA with zero backend dependencies, structured to move cleanly into its own standalone repository.
- Primary runtime: Google Chrome on macOS (`SpeechRecognition` / `webkitSpeechRecognition`), with graceful fallback to manual/constant-speed scroll if unsupported or mic permission is denied.
- Primary language: Spanish (`es-ES`), configurable via `lang` rather than hardcoded inside the alignment or UI layers.
- Minimal dependencies (no heavy UI component libraries, no runtime CSS-in-JS, no backend SDKs).
- Alignment engine is forward-only by default (`allowBlockRestart: false`) to prevent accidental backward jumps, with `allowBlockRestart` parameterized for future opt-in.
- Pure TypeScript core modules (`spanishNormalizer`, `scriptParser`, `alignmentEngine`) have zero DOM/React dependencies.

## Review Focus

- **Web Speech API interim revisions & final replays:** Chrome revises `interimText` mid-phrase and replays the same words in `finalText`; `AlignmentEngine` must not double-advance or trigger false long jumps on repeated/revised tokens. (Tested in Task 3.)
- **Silence timeout auto-reconnect vs intentional pause/stop:** `WebSpeechProvider` must auto-reconnect on unexpected `onend` while active, and must NOT reconnect after explicit `stop()`. (Tested in Task 4.)
- **Spanish punctuation, inverted marks, and numbers in hooks:** Scripts like `"¿Sabías que 3 de cada 10...?"` must align with STT output `"sabías que tres de cada diez"`. (Tested in Task 2 & Task 3.)
- **Manual scroll vs rAF smooth scroll fighting:** Manual wheel/`↑`/`↓` input or clicking a word must immediately move the viewport and re-anchor `cursorWordIndex` without snapping back to the previous voice position. (Tested in Task 6.)
- **Corrupted `localStorage` or whitespace-only script:** Invalid JSON in `localStorage` must fall back to defaults without throwing, and empty/whitespace scripts must prevent entering a broken prompter state. (Tested in Task 5 & Task 6.)

---

## File Structure

- `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html` — Vite + React + TypeScript + Vitest project scaffold.
- `src/core/types.ts` — Shared interfaces and types across all layers.
- `src/core/spanishNormalizer.ts` — Spanish text normalization, phonetic equivalence, number normalization, stopword check, and normalized Levenshtein distance.
- `src/core/scriptParser.ts` — Splits plain text on blank lines into `ScriptBlock[]` and flattened `WordToken[]`.
- `src/core/alignmentEngine.ts` — Pure deterministic fuzzy alignment state machine with forward sliding window, anti-jitter, long-jump confirmation, and manual re-anchoring.
- `src/speech/webSpeechProvider.ts` — Chrome Web Speech API implementation of `SpeechProvider` with capped auto-reconnect and error classification.
- `src/storage/persistence.ts` — Safe `localStorage` read/write for script text and `PrompterSettings` plus defaults.
- `src/components/EditorView.tsx` — Plain-text script editor with block/word count, autosave, and `Cmd/Ctrl + Enter` start shortcut.
- `src/components/PrompterView.tsx` — High-contrast reading surface, dimmed past words, top reading-zone marker, smooth `requestAnimationFrame` scroll controller, mirror mode, manual scroll re-anchoring, click-to-jump, and constant-speed fallback.
- `src/components/PrompterHud.tsx` — Auto-dimming top control bar and compact keyboard-shortcut legend popover.
- `src/components/DebugDrawer.tsx` — Optional live diagnostics drawer (interim/final transcript, normalized tail, match score, cursor/block index, STT status).
- `src/App.tsx`, `src/main.tsx`, `src/styles/tokens.css`, `src/styles/app.css` — Top-level mode switching, styling tokens, and layout.
- `tests/` — Unit and component integration test suite.

---

### Task 1: Project Scaffold, Shared Core Types & Test Runner

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `index.html`
- Create: `src/core/types.ts`
- Create: `src/main.tsx`
- Create: `src/App.tsx`
- Create: `src/styles/tokens.css`
- Create: `src/styles/app.css`
- Test: `tests/smoke.test.ts`

**Interfaces:**
- Produces (`src/core/types.ts`):
  - `WordToken`: `{ index: number; blockIndex: number; wordInBlockIndex: number; raw: string; normalized: string; phonetic: string; isStopword: boolean }`
  - `ScriptBlock`: `{ index: number; startWordIndex: number; endWordIndex: number; text: string }`
  - `ParsedScript`: `{ blocks: ScriptBlock[]; tokens: WordToken[] }`
  - `SpeechStatus`: `'idle' | 'listening' | 'reconnecting' | 'paused' | 'error' | 'unsupported'`
  - `TranscriptEvent`: `{ finalText: string; interimText: string; timestamp: number }`
  - `SpeechErrorEvent`: `{ code: string; message: string }`
  - `SpeechProvider`: `{ start(): void; stop(): void; setLang(lang: string): void; onTranscript(cb: (e: TranscriptEvent) => void): () => void; onStatusChange(cb: (s: SpeechStatus, error?: SpeechErrorEvent) => void): () => void }`
  - `AlignmentConfig`: `{ windowAhead: number; longJumpThreshold: number; minScore: number; longJumpMinContentMatches: number; tailLength: number; allowBlockRestart: boolean }`
  - `AlignmentResult`: `{ cursorWordIndex: number; advanced: boolean; score: number; matchedCount: number; spokenTail: string[]; candidateIndex: number | null }`
  - `PrompterSettings`: `{ fontSizePx: number; columnWidthPx: number; lineHeight: number; readingZonePercent: number; mirror: boolean; autoScrollPxPerSec: number; lang: string }`

- [ ] **Step 1: Initialize `package.json`, `tsconfig.json`, `vite.config.ts`, and `index.html`**

Create `package.json` with scripts `dev`, `build` (`tsc -b && vite build`), `test` (`vitest run`), and `test:watch` (`vitest`). Dependencies: `react`, `react-dom`. DevDependencies: `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`. Configure `vite.config.ts` with React plugin and Vitest `environment: 'jsdom'`. Configure `index.html` with `lang="es"` and title `Voice Teleprompter`.

- [ ] **Step 2: Install dependencies**

Run: `npm install`
Expected: `node_modules` installed cleanly with exit code 0.

- [ ] **Step 3: Create `src/core/types.ts`, minimal `src/main.tsx`, `src/App.tsx`, `src/styles/tokens.css`, `src/styles/app.css`**

Define all shared types listed in `Interfaces` in `src/core/types.ts`. Create minimal placeholder `App.tsx` rendering `<h1>Voice Teleprompter</h1>`, `main.tsx`, and base CSS files.

- [ ] **Step 4: Write and run smoke test (`tests/smoke.test.ts`) and build check**

```ts
import { describe, it, expect } from 'vitest';
import type { SpeechStatus } from '../src/core/types';

describe('scaffold smoke', () => {
  it('supports core speech status union', () => {
    const status: SpeechStatus = 'idle';
    expect(status).toBe('idle');
  });
});
```

Run: `npm test && npm run build`
Expected: PASS (1 test) and clean Vite production build.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json tsconfig.json vite.config.ts index.html src tests docs/superpowers/specs/2026-12-19-voice-teleprompter-design.md
git commit -m "chore: scaffold Vite + React + TypeScript teleprompter project and core types"
```

---

### Task 2: Spanish Normalizer & Script Parser

**Files:**
- Create: `src/core/spanishNormalizer.ts`
- Create: `src/core/scriptParser.ts`
- Test: `tests/spanishNormalizer.test.ts`
- Test: `tests/scriptParser.test.ts`

**Interfaces:**
- Consumes: `WordToken`, `ScriptBlock`, `ParsedScript` from `src/core/types.ts`
- Produces (`src/core/spanishNormalizer.ts`):
  - `normalizeSpanishToken(raw: string): string`
  - `normalizeSpanishNumber(token: string): string`
  - `toPhoneticKey(normalized: string): string`
  - `isSpanishStopword(normalized: string): boolean`
  - `normalizedLevenshtein(a: string, b: string): number` (returns `0` for identical, `1` for completely different)
  - `tokenizeSpanishText(text: string): string[]` (returns normalized non-empty tokens)
- Produces (`src/core/scriptParser.ts`):
  - `parseScript(rawText: string): ParsedScript`

- [ ] **Step 1: Write failing tests in `tests/spanishNormalizer.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import {
  normalizeSpanishToken,
  normalizeSpanishNumber,
  toPhoneticKey,
  isSpanishStopword,
  normalizedLevenshtein,
  tokenizeSpanishText,
} from '../src/core/spanishNormalizer';

describe('spanishNormalizer', () => {
  it('strips diacritics, inverted Spanish punctuation, and lowercases', () => {
    expect(normalizeSpanishToken('¿Sabías')).toBe('sabias');
    expect(normalizeSpanishToken('¡Increíble!')).toBe('increible');
    expect(normalizeSpanishToken('pingüino,')).toBe('pinguino');
    expect(normalizeSpanishToken('español.')).toBe('espanol');
  });

  it('normalizes Spanish number words and digits to a common canonical form', () => {
    expect(normalizeSpanishNumber('3')).toBe('3');
    expect(normalizeSpanishNumber('tres')).toBe('3');
    expect(normalizeSpanishNumber('diez')).toBe('10');
    expect(normalizeSpanishNumber('veinte')).toBe('20');
    expect(normalizeSpanishNumber('cien')).toBe('100');
  });

  it('maps Spanish phonetic equivalences (v->b, silent leading h)', () => {
    expect(toPhoneticKey('vamos')).toBe('bamos');
    expect(toPhoneticKey('hablar')).toBe('ablar');
    expect(toPhoneticKey('hola')).toBe('ola');
  });

  it('identifies Spanish stopwords vs content words', () => {
    expect(isSpanishStopword('de')).toBe(true);
    expect(isSpanishStopword('que')).toBe(true);
    expect(isSpanishStopword('para')).toBe(true);
    expect(isSpanishStopword('camara')).toBe(false);
    expect(isSpanishStopword('gancho')).toBe(false);
  });

  it('computes normalized Levenshtein distance in [0, 1]', () => {
    expect(normalizedLevenshtein('teleprompter', 'teleprompter')).toBe(0);
    expect(normalizedLevenshtein('grabar', 'grabas')).toBeLessThanOrEqual(0.25);
    expect(normalizedLevenshtein('camara', 'elefante')).toBeGreaterThan(0.5);
  });

  it('tokenizes Spanish hooks with numbers and inverted punctuation', () => {
    expect(tokenizeSpanishText('¿Sabías que 3 de cada 10?')).toEqual([
      'sabias', 'que', '3', 'de', 'cada', '10',
    ]);
    expect(tokenizeSpanishText('sabías que tres de cada diez')).toEqual([
      'sabias', 'que', '3', 'de', 'cada', '10',
    ]);
  });
});
```

- [ ] **Step 2: Write failing tests in `tests/scriptParser.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { parseScript } from '../src/core/scriptParser';

describe('scriptParser', () => {
  it('splits plain text on blank lines into hook blocks with word indices', () => {
    const script = parseScript(
      '¿Sabías que 3 pasos bastan?\n\nAhora vamos a verlo en directo.'
    );
    expect(script.blocks).toHaveLength(2);
    expect(script.blocks[0]).toMatchObject({ index: 0, startWordIndex: 0, endWordIndex: 4 });
    expect(script.blocks[1]).toMatchObject({ index: 1, startWordIndex: 5, endWordIndex: 10 });
    expect(script.tokens).toHaveLength(11);
    expect(script.tokens[0]).toMatchObject({
      index: 0,
      blockIndex: 0,
      wordInBlockIndex: 0,
      raw: '¿Sabías',
      normalized: 'sabias',
    });
    expect(script.tokens[2]).toMatchObject({
      raw: '3',
      normalized: '3',
    });
  });

  it('handles empty or whitespace-only scripts safely', () => {
    expect(parseScript('   \n\n  ')).toEqual({ blocks: [], tokens: [] });
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run tests/spanishNormalizer.test.ts tests/scriptParser.test.ts`
Expected: FAIL with module-not-found errors.

- [ ] **Step 4: Implement `src/core/spanishNormalizer.ts` and `src/core/scriptParser.ts`**

- In `spanishNormalizer.ts`: use `NFD` decomposition stripping `\p{Diacritic}` (so `á→a`, `ü→u`, `ñ→n`), strip non-alphanumeric edges/punctuation, map Spanish number words (`cero`..`veinte`, `treinta`..`noventa`, `cien`, `ciento`, `mil`) to digit strings inside `normalizeSpanishNumber` (and call it in `normalizeSpanishToken`), implement `toPhoneticKey` (`v→b`, strip leading `h` when not `ch`), define a curated Spanish stopword `Set`, and implement standard DP Levenshtein divided by `Math.max(a.length, b.length)`.
- In `scriptParser.ts`: trim and split on `/\r?\n\s*\r?\n/`, ignore empty blocks, split each block on whitespace, skip tokens whose `normalized` is empty (e.g. standalone `—`), and build `ScriptBlock[]` + `WordToken[]`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/spanishNormalizer.test.ts tests/scriptParser.test.ts`
Expected: PASS (all tests green).

- [ ] **Step 6: Commit**

```bash
git add src/core/spanishNormalizer.ts src/core/scriptParser.ts tests/spanishNormalizer.test.ts tests/scriptParser.test.ts
git commit -m "feat: add Spanish text normalizer and hook-block script parser"
```

---

### Task 3: Real-Time Fuzzy Alignment Engine

**Files:**
- Create: `src/core/alignmentEngine.ts`
- Test: `tests/alignmentEngine.test.ts`

**Interfaces:**
- Consumes: `ParsedScript`, `AlignmentConfig`, `AlignmentResult`, `TranscriptEvent` from `src/core/types.ts`; `tokenizeSpanishText`, `toPhoneticKey`, `normalizedLevenshtein`, `isSpanishStopword` from `src/core/spanishNormalizer.ts`
- Produces (`src/core/alignmentEngine.ts`):
  - `DEFAULT_ALIGNMENT_CONFIG: AlignmentConfig` (`{ windowAhead: 25, longJumpThreshold: 8, minScore: 0.65, longJumpMinContentMatches: 2, tailLength: 5, allowBlockRestart: false }`)
  - `class AlignmentEngine`:
    - `constructor(script: ParsedScript, config?: Partial<AlignmentConfig>)`
    - `getCursor(): number`
    - `getCurrentBlockIndex(): number`
    - `setCursor(wordIndex: number): void` (clamps to `[0, tokens.length - 1]`, resets rolling transcript state and pending confirmation)
    - `restartCurrentBlock(): number` (moves cursor to `startWordIndex` of current block, resets rolling transcript state, returns new cursor)
    - `processTranscript(event: TranscriptEvent): AlignmentResult`

- [ ] **Step 1: Write failing tests in `tests/alignmentEngine.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { parseScript } from '../src/core/scriptParser';
import { AlignmentEngine } from '../src/core/alignmentEngine';

const SAMPLE = [
  '¿Sabías que 3 segundos definen si la gente se queda viendo tu vídeo?',
  '',
  'Hoy vamos a probar un truco muy sencillo para grabar mirando a cámara.',
  '',
  'El secreto está en mantener frases cortas y un ritmo natural.',
].join('\n');

describe('AlignmentEngine', () => {
  it('advances smoothly on exact Spanish speech including numbers and phonetic variants', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    const r1 = engine.processTranscript({
      finalText: '',
      interimText: 'sabías que tres segundos definen',
      timestamp: 100,
    });
    expect(r1.advanced).toBe(true);
    expect(r1.cursorWordIndex).toBe(4);
  });

  it('handles skipped words and light paraphrasing within the forward window', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    engine.processTranscript({
      finalText: 'sabías que tres segundos definen',
      interimText: '',
      timestamp: 100,
    });
    const r2 = engine.processTranscript({
      finalText: 'sabías que tres segundos definen',
      interimText: 'gente queda viendo tu video',
      timestamp: 200,
    });
    expect(r2.advanced).toBe(true);
    expect(r2.cursorWordIndex).toBe(12);
  });

  it('holds cursor steady during off-script improvisation', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    engine.processTranscript({
      finalText: 'sabías que tres segundos definen',
      interimText: '',
      timestamp: 100,
    });
    const before = engine.getCursor();
    const rImprov = engine.processTranscript({
      finalText: 'sabías que tres segundos definen',
      interimText: 'bueno aquí me desvío un momento hablando del micrófono nuevo',
      timestamp: 200,
    });
    expect(rImprov.advanced).toBe(false);
    expect(engine.getCursor()).toBe(before);
  });

  it('does not double-advance when Chrome replays interim words as finalText', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    engine.processTranscript({
      finalText: '',
      interimText: 'sabías que tres segundos definen',
      timestamp: 100,
    });
    const afterInterim = engine.getCursor();
    const afterFinal = engine.processTranscript({
      finalText: 'sabías que tres segundos definen',
      interimText: '',
      timestamp: 200,
    });
    expect(afterFinal.cursorWordIndex).toBe(afterInterim);
  });

  it('does not jump forward on a single stray stopword', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    const r = engine.processTranscript({
      finalText: '',
      interimText: 'que de el para',
      timestamp: 100,
    });
    expect(r.advanced).toBe(false);
    expect(engine.getCursor()).toBe(0);
  });

  it('requires stronger evidence for long jumps (>8 words) and re-locks cleanly', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    // Single content word far ahead should not trigger a long jump
    const weak = engine.processTranscript({
      finalText: '',
      interimText: 'sencillo',
      timestamp: 100,
    });
    expect(weak.advanced).toBe(false);

    // Clear phrase ahead re-locks across the gap
    const strong = engine.processTranscript({
      finalText: '',
      interimText: 'truco muy sencillo para grabar',
      timestamp: 200,
    });
    expect(strong.advanced).toBe(true);
    expect(strong.cursorWordIndex).toBeGreaterThanOrEqual(19);
  });

  it('stays forward-only by default and supports restartCurrentBlock() and setCursor()', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    engine.setCursor(18);
    expect(engine.getCurrentBlockIndex()).toBe(1);

    // Repeating block 1 start should NOT jump backwards when allowBlockRestart is false
    const repeat = engine.processTranscript({
      finalText: '',
      interimText: 'hoy vamos a probar',
      timestamp: 100,
    });
    expect(repeat.cursorWordIndex).toBe(18);

    // Explicit restart moves to block 1 startWordIndex (13)
    expect(engine.restartCurrentBlock()).toBe(13);
    expect(engine.getCursor()).toBe(13);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/alignmentEngine.test.ts`
Expected: FAIL with module-not-found error.

- [ ] **Step 3: Implement `src/core/alignmentEngine.ts`**

Algorithm details to implement:
- Maintain `cursorWordIndex`, `lastProcessedTranscript` (normalized string of `finalText + ' ' + interimText` after the last manual reset), and `ignoredPrefixTokens` (when `setCursor` or `restartCurrentBlock` is called mid-session, record the current normalized `finalText` length so stale earlier `finalText` doesn't pull the cursor back/forward).
- Extract the last `tailLength` (default `5`) normalized spoken tokens from the active transcript suffix.
- Search candidate end positions `endIdx` in `[cursorWordIndex, Math.min(tokens.length - 1, cursorWordIndex + windowAhead)]`. (When `allowBlockRestart` is `true`, also evaluate `[blockStart, cursorWordIndex - 1]` with a stricter threshold `minScore + 0.15` and at least 2 content matches.)
- For each candidate `endIdx`, align the spoken tail backwards/locally against the script slice ending at `endIdx` (allowing up to 1–2 skipped/inserted tokens), computing weighted similarity where:
  - Token similarity = `1` if `normalized` or `phonetic` match exactly, else `1 - normalizedLevenshtein(a, b)` if distance `<= 0.25`, else `0`.
  - Weight = `0.25` for stopwords, `1.0` for content words.
  - Require at least 1 matched content word (`matchedContentCount >= 1`) for short advances, and `>= longJumpMinContentMatches` (`2`) for jumps `> longJumpThreshold` (`8`).
  - Subtract a small linear distance penalty (`distance * 0.008`) so closer forward positions win ties.
- Commit `cursorWordIndex = best.endIdx` only when `best.endIdx > cursorWordIndex` (or `< cursorWordIndex` when `allowBlockRestart` is enabled and strict threshold passes) and `best.score >= minScore`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/alignmentEngine.test.ts`
Expected: PASS (all 7 tests green).

- [ ] **Step 5: Commit**

```bash
git add src/core/alignmentEngine.ts tests/alignmentEngine.test.ts
git commit -m "feat: implement Spanish fuzzy AlignmentEngine with anti-jitter and long-jump guards"
```

---

### Task 4: Pluggable `WebSpeechProvider` with Auto-Reconnect

**Files:**
- Create: `src/speech/webSpeechProvider.ts`
- Test: `tests/webSpeechProvider.test.ts`

**Interfaces:**
- Consumes: `SpeechProvider`, `SpeechStatus`, `TranscriptEvent`, `SpeechErrorEvent` from `src/core/types.ts`
- Produces (`src/speech/webSpeechProvider.ts`):
  - `WebSpeechProviderOptions`: `{ lang?: string; reconnectDelayMs?: number; maxReconnectDelayMs?: number; recognitionFactory?: () => SpeechRecognitionLike | null }`
  - `class WebSpeechProvider implements SpeechProvider`

- [ ] **Step 1: Write failing tests in `tests/webSpeechProvider.test.ts`**

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WebSpeechProvider } from '../src/speech/webSpeechProvider';
import type { SpeechStatus, TranscriptEvent } from '../src/core/types';

function createMockRecognition() {
  return {
    continuous: false,
    interimResults: false,
    lang: '',
    start: vi.fn(),
    stop: vi.fn(),
    abort: vi.fn(),
    onstart: null as (() => void) | null,
    onend: null as (() => void) | null,
    onresult: null as ((event: unknown) => void) | null,
    onerror: null as ((event: { error: string; message?: string }) => void) | null,
  };
}

describe('WebSpeechProvider', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('reports unsupported when browser lacks SpeechRecognition', () => {
    const statuses: SpeechStatus[] = [];
    const provider = new WebSpeechProvider({ recognitionFactory: () => null });
    provider.onStatusChange((s) => statuses.push(s));
    provider.start();
    expect(statuses).toContain('unsupported');
  });

  it('emits final and interim transcripts from SpeechRecognition results', () => {
    const mock = createMockRecognition();
    const events: TranscriptEvent[] = [];
    const provider = new WebSpeechProvider({ recognitionFactory: () => mock });
    provider.onTranscript((e) => events.push(e));
    provider.start();
    expect(mock.continuous).toBe(true);
    expect(mock.interimResults).toBe(true);
    expect(mock.lang).toBe('es-ES');

    mock.onresult?.({
      results: [
        Object.assign([{ transcript: 'hola mundo' }], { isFinal: true }),
        Object.assign([{ transcript: 'como estas' }], { isFinal: false }),
      ],
    });

    expect(events).toHaveLength(1);
    expect(events[0].finalText).toBe('hola mundo');
    expect(events[0].interimText).toBe('como estas');
  });

  it('auto-reconnects after unexpected onend while active, but NOT after stop()', () => {
    const instances: ReturnType<typeof createMockRecognition>[] = [];
    const provider = new WebSpeechProvider({
      reconnectDelayMs: 150,
      recognitionFactory: () => {
        const inst = createMockRecognition();
        instances.push(inst);
        return inst;
      },
    });
    const statuses: SpeechStatus[] = [];
    provider.onStatusChange((s) => statuses.push(s));

    provider.start();
    instances[0].onstart?.();
    instances[0].onend?.(); // simulated Chrome silence timeout

    expect(statuses).toContain('reconnecting');
    vi.advanceTimersByTime(150);
    expect(instances).toHaveLength(2);
    expect(instances[1].start).toHaveBeenCalledTimes(1);

    // Explicit stop must NOT trigger reconnect
    provider.stop();
    instances[1].onend?.();
    vi.advanceTimersByTime(1000);
    expect(instances).toHaveLength(2);
    expect(statuses[statuses.length - 1]).toBe('paused');
  });

  it('stops reconnecting on fatal permission error (not-allowed)', () => {
    const mock = createMockRecognition();
    const statuses: SpeechStatus[] = [];
    const provider = new WebSpeechProvider({
      reconnectDelayMs: 150,
      recognitionFactory: () => mock,
    });
    provider.onStatusChange((s) => statuses.push(s));
    provider.start();
    mock.onerror?.({ error: 'not-allowed' });
    mock.onend?.();
    vi.advanceTimersByTime(1000);
    expect(mock.start).toHaveBeenCalledTimes(1);
    expect(statuses).toContain('error');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/webSpeechProvider.test.ts`
Expected: FAIL with module-not-found error.

- [ ] **Step 3: Implement `src/speech/webSpeechProvider.ts`**

Implement `WebSpeechProvider` with:
- Default `recognitionFactory` checking `window.SpeechRecognition || window.webkitSpeechRecognition`.
- `isActive` flag cleared on `stop()` and fatal errors (`not-allowed`, `service-not-allowed`, `audio-capture`).
- Capped exponential backoff on unexpected `onend` (`150ms` → `300ms` → `600ms` → max `2000ms`), reset to `150ms` on successful `onstart`.
- Accumulate `finalText` across reconnect sessions (or concatenate `results` per session cleanly) so the consumer receives continuous transcripts.
- `setLang(lang)` updates `this.lang` for current/next session.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/webSpeechProvider.test.ts`
Expected: PASS (all 4 tests green).

- [ ] **Step 5: Commit**

```bash
git add src/speech/webSpeechProvider.ts tests/webSpeechProvider.test.ts
git commit -m "feat: add pluggable WebSpeechProvider with auto-reconnect and error handling"
```

---

### Task 5: LocalStorage Persistence & Editor View

**Files:**
- Create: `src/storage/persistence.ts`
- Create: `src/components/EditorView.tsx`
- Test: `tests/persistence.test.ts`

**Interfaces:**
- Consumes: `PrompterSettings` from `src/core/types.ts`; `parseScript` from `src/core/scriptParser.ts`
- Produces (`src/storage/persistence.ts`):
  - `DEFAULT_SCRIPT: string` (short Spanish hook-phrase starter script demonstrating blank-line blocks)
  - `DEFAULT_SETTINGS: PrompterSettings` (`{ fontSizePx: 44, columnWidthPx: 680, lineHeight: 1.45, readingZonePercent: 28, mirror: false, autoScrollPxPerSec: 55, lang: 'es-ES' }`)
  - `loadScript(): string`
  - `saveScript(text: string): void`
  - `loadSettings(): PrompterSettings`
  - `saveSettings(settings: PrompterSettings): void`
- Produces (`src/components/EditorView.tsx`):
  - `EditorViewProps`: `{ script: string; onChange: (text: string) => void; onStart: () => void }`
  - `export function EditorView(props: EditorViewProps)`

- [ ] **Step 1: Write failing tests in `tests/persistence.test.ts`**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import {
  DEFAULT_SCRIPT,
  DEFAULT_SETTINGS,
  loadScript,
  saveScript,
  loadSettings,
  saveSettings,
} from '../src/storage/persistence';

describe('persistence', () => {
  beforeEach(() => localStorage.clear());

  it('returns default script and settings when storage is empty', () => {
    expect(loadScript()).toBe(DEFAULT_SCRIPT);
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('persists and reloads script and settings', () => {
    saveScript('Gancho 1\n\nGancho 2');
    saveSettings({ ...DEFAULT_SETTINGS, fontSizePx: 56, mirror: true });
    expect(loadScript()).toBe('Gancho 1\n\nGancho 2');
    expect(loadSettings()).toMatchObject({ fontSizePx: 56, mirror: true });
  });

  it('recovers gracefully from corrupted JSON in localStorage', () => {
    localStorage.setItem('voice-teleprompter:settings', '{bad json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/persistence.test.ts`
Expected: FAIL with module-not-found error.

- [ ] **Step 3: Implement `src/storage/persistence.ts` and `src/components/EditorView.tsx`**

- `persistence.ts`: wrap `localStorage` access in `try/catch`, merge loaded settings with `DEFAULT_SETTINGS` so missing/invalid fields fall back cleanly.
- `EditorView.tsx`: clean dark-mode editor with `<textarea aria-label="Guion">`, live count of blocks (`parseScript(script).blocks.length`) and words, disabled "Iniciar Prompter" button when `parseScript(script).tokens.length === 0`, and `Cmd/Ctrl + Enter` keyboard handler to start immediately.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/persistence.test.ts`
Expected: PASS (all 3 tests green).

- [ ] **Step 5: Commit**

```bash
git add src/storage/persistence.ts src/components/EditorView.tsx tests/persistence.test.ts
git commit -m "feat: add localStorage persistence and plain-text EditorView"
```

---

### Task 6: Prompter View, Smooth Scroll Controller, HUD, Debug Drawer & App Wiring

**Files:**
- Create: `src/components/PrompterHud.tsx`
- Create: `src/components/DebugDrawer.tsx`
- Create: `src/components/PrompterView.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles/tokens.css`
- Modify: `src/styles/app.css`
- Test: `tests/prompterFlow.test.tsx`

**Interfaces:**
- Consumes: `ParsedScript`, `PrompterSettings`, `SpeechProvider`, `SpeechStatus`, `TranscriptEvent`, `AlignmentResult` from `src/core/types.ts`; `AlignmentEngine` from `src/core/alignmentEngine.ts`; `WebSpeechProvider` from `src/speech/webSpeechProvider.ts`; `EditorView` from `src/components/EditorView.tsx`; persistence helpers from `src/storage/persistence.ts`
- Produces:
  - `PrompterViewProps`: `{ script: ParsedScript; settings: PrompterSettings; onUpdateSettings: (patch: Partial<PrompterSettings>) => void; onExit: () => void; speechProvider?: SpeechProvider }`
  - `AppProps`: `{ speechProvider?: SpeechProvider }` (optional injection for deterministic testing; defaults to `new WebSpeechProvider({ lang: settings.lang })`)

- [ ] **Step 1: Write failing integration tests in `tests/prompterFlow.test.tsx`**

```tsx
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { App } from '../src/App';
import type { SpeechProvider, SpeechStatus, TranscriptEvent } from '../src/core/types';

function createFakeProvider() {
  let transcriptCb: ((e: TranscriptEvent) => void) | null = null;
  let statusCb: ((s: SpeechStatus) => void) | null = null;
  let running = false;
  const provider: SpeechProvider = {
    start: () => { running = true; statusCb?.('listening'); },
    stop: () => { running = false; statusCb?.('paused'); },
    setLang: () => {},
    onTranscript: (cb) => { transcriptCb = cb; return () => { transcriptCb = null; }; },
    onStatusChange: (cb) => { statusCb = cb; return () => { statusCb = null; }; },
  };
  return {
    provider,
    emitTranscript: (finalText: string, interimText = '') =>
      transcriptCb?.({ finalText, interimText, timestamp: Date.now() }),
    emitStatus: (status: SpeechStatus) => statusCb?.(status),
    isRunning: () => running,
  };
}

describe('Voice Teleprompter end-to-end flow', () => {
  beforeEach(() => localStorage.clear());

  it('prevents starting with empty script and enters prompter with valid text', () => {
    const fake = createFakeProvider();
    render(<App speechProvider={fake.provider} />);
    const textarea = screen.getByLabelText('Guion');
    fireEvent.change(textarea, { target: { value: '   ' } });
    expect(screen.getByRole('button', { name: /iniciar prompter/i })).toBeDisabled();

    fireEvent.change(textarea, {
      target: { value: 'Primera frase gancho aquí.\n\nSegunda frase gancho ahora.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /iniciar prompter/i }));
    expect(screen.getByTestId('prompter-canvas')).toBeInTheDocument();
  });

  it('tracks voice transcripts, restarts current block with R, toggles mirror with M and debug with D', () => {
    const fake = createFakeProvider();
    render(<App speechProvider={fake.provider} />);
    const textarea = screen.getByLabelText('Guion');
    fireEvent.change(textarea, {
      target: { value: 'Primera frase gancho aquí.\n\nSegunda frase gancho ahora.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /iniciar prompter/i }));

    fake.emitTranscript('', 'segunda frase gancho');
    expect(screen.getByTestId('word-6')).toHaveAttribute('data-state', 'active');

    // Restart current block (block 1 starts at word index 4)
    fireEvent.keyDown(window, { key: 'r' });
    expect(screen.getByTestId('word-4')).toHaveAttribute('data-state', 'active');

    // Mirror mode
    fireEvent.keyDown(window, { key: 'm' });
    expect(screen.getByTestId('prompter-canvas')).toHaveAttribute('data-mirror', 'true');

    // Debug drawer
    fireEvent.keyDown(window, { key: 'd' });
    expect(screen.getByTestId('debug-drawer')).toBeInTheDocument();

    // Pause/resume with Space
    expect(fake.isRunning()).toBe(true);
    fireEvent.keyDown(window, { key: ' ' });
    expect(fake.isRunning()).toBe(false);
  });

  it('re-anchors cursor when clicking a word and shows fallback notice when STT is unsupported', () => {
    const fake = createFakeProvider();
    render(<App speechProvider={fake.provider} />);
    const textarea = screen.getByLabelText('Guion');
    fireEvent.change(textarea, { target: { value: 'Uno dos tres cuatro cinco.' } });
    fireEvent.click(screen.getByRole('button', { name: /iniciar prompter/i }));

    fireEvent.click(screen.getByTestId('word-3'));
    expect(screen.getByTestId('word-3')).toHaveAttribute('data-state', 'active');

    // Manual ArrowDown yields smooth scroll and re-anchors forward without snapping back
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(screen.getByTestId('word-3')).not.toHaveAttribute('data-state', 'active');

    fake.emitStatus('unsupported');
    expect(screen.getByRole('status')).toHaveTextContent(/no soportado|manual/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/prompterFlow.test.tsx`
Expected: FAIL with missing components/elements.

- [ ] **Step 3: Implement `PrompterHud.tsx`, `DebugDrawer.tsx`, `PrompterView.tsx`, `App.tsx`, and CSS styling**

Key implementation requirements from spec:
- **`PrompterView.tsx`:**
  - Pure black `#000000` canvas, high-contrast `#FFFFFF` upcoming text, `opacity: 0.35` for `data-state="read"`, subtle highlight for `data-state="active"`, subtle `▶` reading-zone marker fixed at `settings.readingZonePercent` (default `28%`) from top.
  - Horizontal mirror (`transform: scaleX(-1)`) on the reading container when `settings.mirror` is `true` (`data-mirror="true"`).
  - Smooth `requestAnimationFrame` scroll loop interpolating `scrollTop` toward the active word's offset minus the reading-zone Y coordinate (factor ~`0.12` per frame).
  - Manual scroll override: on `wheel` or `ArrowUp`/`ArrowDown`, pause smooth-scroll snap for ~400 ms and find the word element closest to the reading-zone Y coordinate, calling `engine.setCursor(nearestWordIndex)` so voice tracking immediately re-anchors there.
  - Constant-speed fallback mode (`S` key or HUD button): advances `scrollTop` at `settings.autoScrollPxPerSec` pixels/sec via `requestAnimationFrame` and updates cursor as words pass the reading zone; pauses voice tracking while active.
  - Keyboard shortcuts on `window` (ignoring when an `<input>`/`<textarea>` is focused): `Space` (toggle voice listening/paused), `R` (restart current block), `M` (toggle mirror), `D` (toggle debug drawer), `S` (toggle constant-speed fallback), `+`/`=` and `-` (font size ±4px), `ArrowUp`/`ArrowDown` (manual scroll + re-anchor), `Esc` (stop STT and return to editor).
  - Non-intrusive status banner (`role="status"`) when `status === 'unsupported'` or `'error'` explaining that manual / constant-speed scroll (`S`) is ready to use.
- **`PrompterHud.tsx`:**
  - Compact top bar that dims to `opacity: 0.18` while `status === 'listening'` and reveals to `opacity: 1` on hover/focus.
  - Controls: status indicator dot + label, Pause/Listen button, Auto-scroll (`S`) + speed slider, Font size `A-`/`A+`, Column width slider (360px narrow webcam-strip to 1000px wide), Mirror toggle, Debug toggle, Shortcuts `?` popover, Edit (`Esc`) button.
- **`DebugDrawer.tsx`:**
  - Compact bottom-right drawer (`data-testid="debug-drawer"`) showing STT status, raw `finalText` tail + `interimText`, normalized `spokenTail`, last alignment `score`, `cursorWordIndex`, and `blockIndex`.
- **`App.tsx`:**
  - Loads initial script and settings from `persistence.ts`, autosaves changes to `localStorage`, switches cleanly between `EditorView` and `PrompterView`.

- [ ] **Step 4: Run full test suite and production build**

Run: `npm test && npm run build`
Expected: PASS (all unit + integration tests green) and zero TypeScript/Vite build errors.

- [ ] **Step 5: Commit**

```bash
git add src tests
git commit -m "feat: implement PrompterView, smooth scroll, HUD, DebugDrawer, and App wiring"
```
