# Version Badge & `release-please` Setup

**Date:** 2026-12-20
**Branch:** `alfupe/print-version`
**Size:** Small change

## Intent & Why

Opening the deployed PWA (`vite-plugin-pwa` with `registerType: 'autoUpdate'`) gives no visual clue about whether the browser is serving the latest build or a cached older one. At the same time, we want automated semver versioning and a `CHANGELOG.md` following the `release-please` convention already used in `pepito` and adopted in `yabbadabbadev/versioning` (**Opción 1**).

## Goals, Non-Goals & Anti-Goals

**Goals**
- Show the current build identifier (`v<semver>+<shortSha>`, e.g. `v0.1.0+88d896d`) in a subtle spot in `EditorView` so it is visible immediately when opening the app.
- Inject version and commit SHA at build time via Vite `define`, sourced from `package.json` and `VERCEL_GIT_COMMIT_SHA` → `GITHUB_SHA` → `git rev-parse --short HEAD` (with clean fallback when git metadata is unavailable).
- Configure `googleapis/release-please-action` on `main` to manage semver bumps in `package.json` and `CHANGELOG.md` (no npm publish).
- Keep everything in a single PR (`alfupe/print-version`).

**Non-Goals**
- Publishing packages to npm.
- Blocking or altering continuous Vercel deployments on merges to `main`.
- Showing the version inside `PrompterView` (recording mode stays clean and unaffected by mirror mode).
- Changing service worker registration/update behavior (`autoUpdate`) or adding runtime polling for new versions.

**Anti-Goals**
- Adding visual clutter or mirrored text during recording in `PrompterView`.
- Hardcoding a version string in UI code that drifts from `package.json`.
- Failing local/CI builds if `git` is unavailable or the checkout is detached/shallow.

## Constraints

- Follow `AGENTS.md`: pure `src/core/` (no DOM/React/`window`), Spanish UI copy, zero UI frameworks, TDD, `npm run lint`, `npm run build`, and `npm test -- --run`.
- Default branch in `voice-teleprompter` is `main`.
- `package.json` is already at `"version": "0.1.0"`, so `.release-please-manifest.json` starts at `{ ".": "0.1.0" }`.
- Pin `googleapis/release-please-action` to full commit SHA (`45996ed1f6d02564a971a2fa1b5860e934307cf7 # v5.0.0`), matching `pepito` and compatible with `.github/dependabot.yml`.
- Because the workflow uses `GITHUB_TOKEN`, release PRs created by `release-please` will not automatically trigger `pr.yml` (same caveat already documented in `.github/workflows/nvmrc.yml`).

## Approaches

| Decision | Options Considered | Picked | Why |
|---|---|---|---|
| **UI placement** | **A:** `EditorView` footer only. **B:** Fixed corner overlay in both `EditorView` and `PrompterView`. | **A** | Visible immediately on launch to check cache freshness while keeping `PrompterView` distraction-free and outside the `scaleX(-1)` mirror transform. |
| **PR scope** | **Single PR:** `release-please` + Vite `define` + UI badge together. **Two PRs:** separate CI config from UI. | **Single PR** | Chosen by Alex for this small, cohesive change. |
| **Version format** | **`semver+shortSha`:** `v0.1.0+88d896d`. **`semver` only:** `v0.1.0`. | **`semver+shortSha`** | Distinguishes consecutive merges to `main` deployed before the release PR is merged. |

## Design

### 1. `release-please` Configuration (no npm publish)
- `release-please-config.json` — mirrors `/Users/alex/Dev/pepito/release-please-config.json`:
  - `release-type: "node"`
  - `changelog-path: "CHANGELOG.md"`
  - `include-component-in-tag: false`
  - `bump-minor-pre-major: true`
  - `bump-patch-for-minor-pre-major: false`
- `.release-please-manifest.json`: `{ ".": "0.1.0" }`
- `.github/workflows/release.yml`:
  - Trigger: `push` on `branches: [main]`
  - Workflow default `permissions: contents: read`
  - Single job `release` with `timeout-minutes: 10` and job-scoped `permissions: { contents: write, pull-requests: write, issues: write }`
  - Step: `uses: googleapis/release-please-action@45996ed1f6d02564a971a2fa1b5860e934307cf7 # v5.0.0`

### 2. Build-Time Version Injection
- In `vite.config.ts`:
  - Read `version` from `package.json`.
  - Resolve commit SHA with fallback chain: `process.env.VERCEL_GIT_COMMIT_SHA` → `process.env.GITHUB_SHA` → `execSync('git rev-parse --short=7 HEAD')` (inside `try/catch`, returning `""` if unavailable).
  - Normalize non-empty SHA values by trimming and slicing to 7 lowercase characters.
  - Inject via `define`: `__APP_VERSION__` and `__APP_COMMIT_SHA__`.
- Declare both globals in `src/vite-env.d.ts` (`declare const __APP_VERSION__: string;` / `declare const __APP_COMMIT_SHA__: string;`).

### 3. Pure Formatter (`src/core/appVersion.ts`)
- Export `formatAppVersion(version: string, commitSha?: string): string`:
  - Strips a leading `v` if already present, prefixes with `v`.
  - Trims/normalizes `commitSha` (if non-empty after normalization, appends `+<shortSha>`).
  - Example: `formatAppVersion('0.1.0', '88d896d1234')` → `'v0.1.0+88d896d'`, `formatAppVersion('0.1.0', '')` → `'v0.1.0'`.

### 4. UI Display (`src/components/EditorView.tsx` & `src/styles/app.css`)
- Render the formatted version string inside `.editor-footer` as a subtle element (`.editor-version`), with `color: var(--text-muted)`, `font-variant-numeric: tabular-nums`, and a Spanish `title` (e.g. `Versión de la compilación: v0.1.0+88d896d`).
- Ensure `.editor-footer` remains balanced on wide screens and stacks cleanly on narrow viewports (`@container editor (inline-size <= 30rem)`).
- Keep `PrompterView` and `PrompterHud` untouched.

## Left to the Builder

- Exact test organization (`tests/appVersion.test.ts` for the formatter and assertions in `tests/editorView.test.tsx` for visibility in `EditorView` and absence in `PrompterView`).
- Exact spacing/grouping inside `.editor-footer` (e.g., grouping the shortcut hint and version label together on the right side on desktop).
- Safe `git` invocation details in `vite.config.ts` so `stderr` stays quiet when git is unavailable.
