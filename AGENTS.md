# AGENTS.md — Voice Teleprompter (Spanish)

Lean ground rules auto-loaded by AI agents working on `yabbadabbadev/voice-teleprompter`. Detailed runbooks live in on-demand reference docs so worker context stays focused.

## Project & Stack

- **What:** Standalone, 100% client-side **Spanish voice-following teleprompter** SPA targeting Google Chrome on macOS (OBS + FaceTime HD webcam workflow).
- **Stack:** Vite + React + TypeScript + plain CSS (CSS custom properties, zero UI framework, zero backend).
- **Testing:** Vitest Browser Mode (Playwright + `@yabbadabbadev/pepito/react`).
- **Pipeline:** `SpeechProvider` (`src/speech/`) → `AlignmentEngine` + `SpanishNormalizer` + `ScriptParser` (`src/core/`) → `PrompterView` / `PrompterHud` / `DebugDrawer` (`src/components/`).

## Commands

- `npm install` / `npm ci` — install dependencies
- `npm run dev` — start Vite dev server
- `npm run lint` — run Oxlint across the repository
- `npm test -- --run` — run Vitest suite once (`npm test` starts watch mode)
- `npm run build` — typecheck (`tsc -b`) and build production bundle
- `npm run preview` — preview production build locally

## Architectural Guardrails

1. **Pure core modules:** `src/core/` must remain pure TypeScript with zero DOM, `window`, or React dependencies.
2. **Pluggable STT boundary:** Keep all `SpeechRecognition` / `webkitSpeechRecognition` code strictly inside `src/speech/`. Never leak browser speech APIs into React components or `src/core/`.
3. **Spanish-first, locale-configurable:** Default to `es-ES`, but pass `lang` via settings/options instead of hardcoding locales.
4. **Forward-only by default:** `AlignmentEngine` defaults to `allowBlockRestart: false` to prevent accidental backward jumps; keep `allowBlockRestart` parameterized for future opt-in.
5. **Safe lookup tables:** Prefer `Map` / `Set` over plain objects for word/token dictionaries (real Spanish words like `"constructor"` collide with `Object.prototype`).

## Agentic Ground Rules

- **Chain of small steps (TDD):** Write failing tests first (RED), implement the minimum clean code (GREEN), and verify `npm run lint && npm test -- --run && npm run build` before committing.
- **Focused slices & PRs:** `1 sub-issue = 1 slice = 1 Orca child worktree = 1 Draft PR` (`--parent-worktree current`, `Closes #<sub-issue>`, `Part of #<parent>`). Mark **Ready** only when local and CI checks are green. Workers do not spawn subagents or self-approve reviews.
- **Feedback flip & review threads:** Every slice gets an independent read-only review before marking Ready. After pushing review fixes, resolve fixed threads via `resolveReviewThread` and check `mergeStateStatus` → [`docs/workflow/agentic-delivery.md`](docs/workflow/agentic-delivery.md).
- **Event-driven PR tracking:** After opening or resuming a PR, read state once and launch `gh event listen` in the background (no polling); re-subscribe after each event while open → [`docs/workflow/agentic-delivery.md`](docs/workflow/agentic-delivery.md).
- **Visual PR Artifacts:** For visible UI changes, publish/update a before/after visual report (desktop + `960×640`) with `gh pr-artifact`—never commit temporary screenshots to the repo → [`docs/workflow/agentic-delivery.md`](docs/workflow/agentic-delivery.md).
- **Active partner & alignment:** Flag ambiguities, contradictions, or risky assumptions before coding—never silently guess around a broken requirement.
- **Noise cancellation:** Keep responses concise, evidence-backed (file paths, commands, outputs), and free of filler.
- **Extract knowledge:** When a session uncovers a non-obvious pitfall or rule, record it in docs/tests rather than leaving it in ephemeral chat.
- **No unapproved external merges:** Never merge PRs into `main` without explicit user approval.
- **Clean lifecycle (squash-merge aware):** On `MERGED`, audit `git status --short --ignored`, `headRefOid`, stashes, and `childWorktreeIds`; remove clean child worktrees (`--delete-branch`), close the parent `feature-plan` issue once all sub-issues are closed, and retire the orchestrator worktree → [`docs/workflow/agentic-delivery.md`](docs/workflow/agentic-delivery.md).

## Reference Docs (Load On Demand)

- **Design Spec:** `docs/superpowers/specs/2026-12-19-voice-teleprompter-design.md`
- **Implementation Plan:** `docs/superpowers/plans/2026-12-19-voice-teleprompter.md`
- **Timed Script Format (User & Agent Guide):** `docs/script-format.md`
- **Orchestrator & Orca/GitHub Sub-Issue Runbook:** `docs/workflow/agentic-delivery.md` (read when creating `feature-plan` issues, Orca child worktrees, or stacked PRs)
