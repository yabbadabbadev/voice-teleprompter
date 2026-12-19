# AGENTS.md — Voice Teleprompter (Spanish)

Repository-level instructions for AI coding agents working on `yabbadabbadev/voice-teleprompter`.

## Project Overview

A standalone, 100% client-side **Spanish voice-following teleprompter** SPA targeting Google Chrome on macOS (OBS + FaceTime HD webcam workflow).

- **Design Spec:** `docs/superpowers/specs/2026-12-19-voice-teleprompter-design.md`
- **Implementation Plan:** `docs/superpowers/plans/2026-12-19-voice-teleprompter.md`

## Stack & Architecture

- **Frontend:** Vite + React + TypeScript + plain CSS with CSS custom properties (no heavy UI libraries, zero backend).
- **Testing:** Vitest + `jsdom` + `@testing-library/react`.
- **Pipeline:**
  `SpeechProvider` (`src/speech/`) → `AlignmentEngine` + `SpanishNormalizer` + `ScriptParser` (`src/core/`) → `PrompterView` / `PrompterHud` / `DebugDrawer` (`src/components/`).

## Commands

- `npm install` — install dependencies
- `npm run dev` — start local Vite dev server
- `npm test` — run Vitest suite once
- `npm run build` — typecheck (`tsc -b`) and build production bundle

## Core Conventions & Guardrails

1. **Pure core modules:** Files in `src/core/` must stay pure TypeScript with zero DOM, `window`, or React dependencies so they remain fast and deterministic to unit test.
2. **Pluggable STT boundary:** All speech recognition logic stays behind `SpeechProvider` (`src/core/types.ts`). Do not leak `webkitSpeechRecognition` into React components or the alignment engine.
3. **Spanish-first, locale-configurable:** Default to `es-ES`, but accept `lang` via settings/options rather than hardcoding Spanish locale strings across UI/alignment code.
4. **Forward-only by default:** `AlignmentEngine` defaults to `allowBlockRestart: false` to prevent accidental backward jumps during takes. Keep `allowBlockRestart` parameterized for future opt-in.
5. **TDD & verification:** Write failing tests first for core logic and user flows. Run `npm test && npm run build` before committing or opening a PR.
6. **Git & PR hygiene:** Work in isolated feature branches / worktrees (`.worktrees/` is git-ignored). Reference the corresponding slice issue (`Closes #N`) in every PR.
