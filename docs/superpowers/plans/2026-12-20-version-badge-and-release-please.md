# Version Badge & `release-please` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the current build version (`v<semver>+<shortSha>`) subtly in the `EditorView` footer and configure `release-please` on `main` (without npm publish) for automated semver bumps and `CHANGELOG.md`.

**Architecture:** `vite.config.ts` reads `version` from `package.json` and resolves the short commit SHA from env/git, injecting `__APP_VERSION__` and `__APP_COMMIT_SHA__` unconditionally via `define` so dev, build, and Vitest all receive them. A pure `src/core/appVersion.ts` formatter turns those globals into `v<semver>+<shortSha>` (or `v<semver>` when SHA is absent/invalid), rendered inside `.editor-footer` in `EditorView`. Three config files add `release-please` mirroring `/Users/alex/Dev/pepito` for branch `main` with no `publish` job.

**Tech Stack:** Vite 8, React 19, TypeScript 7, Vitest (browser/Playwright), `@yabbadabbadev/pepito`, Oxlint, GitHub Actions (`googleapis/release-please-action`).

**Spec:** [2026-12-20-version-badge-and-release-please-design.md](../specs/2026-12-20-version-badge-and-release-please-design.md)

## Global Constraints

- Keep `src/core/` pure TypeScript with zero DOM, `window`, or React dependencies.
- Keep Spanish UI copy (`Versión de la compilación: ...`).
- Keep zero UI framework additions and zero runtime network calls.
- Keep `PrompterView` and `PrompterHud` completely untouched.
- Default branch is `main`; `.release-please-manifest.json` starts at `{ ".": "0.1.0" }` matching `package.json`.
- Pin `googleapis/release-please-action` to `45996ed1f6d02564a971a2fa1b5860e934307cf7 # v5.0.0`.
- Follow TDD: write failing test first, confirm failure, implement minimal code, confirm pass, commit.
- Verify `npm run lint`, `npm run build`, and `npm test -- --run` pass before finishing.
- Do not merge to `main` without explicit user approval.

## Review Focus

1. Commit SHA with surrounding whitespace or uppercase letters (e.g. `"  88D896DFA12\n"`) → normalized to lowercase 7-char `"88d896d"` → `"v0.1.0+88d896d"`.
2. Commit SHA missing, blank, or non-hex (e.g. `""`, `"   "`, `undefined`, `"unknown"`) → yields `"v0.1.0"` with no dangling `+`.
3. Version string with leading `v` or whitespace (e.g. `" v0.1.0 "`) → yields `"v0.1.0"`, never `"vv0.1.0"`.
4. `git rev-parse` failing in a shallow/non-git build environment → `vite.config.ts` catches the error quietly and defines `__APP_COMMIT_SHA__ = ""` without failing build or tests.
5. Narrow viewport (`<= 30rem`) and `PrompterView` mirror mode → `.editor-footer` stacks cleanly without clipping, and `.editor-version` is absent once entering `PrompterView`.

---

### Task 1: Pure `formatAppVersion` Helper & Build-Time Vite Injection

**Files:**
- Create: `src/core/appVersion.ts`
- Modify: `vite.config.ts`
- Modify: `src/vite-env.d.ts`
- Test: `tests/appVersion.test.ts`

**Interfaces:**
- Produces:
  - `formatAppVersion(version: string, commitSha?: string): string` exported from `src/core/appVersion.ts`
  - Global build-time constants `__APP_VERSION__: string` and `__APP_COMMIT_SHA__: string` declared in `src/vite-env.d.ts` and defined in `vite.config.ts`

- [ ] **Step 1: Write failing unit tests in `tests/appVersion.test.ts`**

```ts
import { describe, it, expect } from 'vitest'
import { formatAppVersion } from '../src/core/appVersion'

describe('formatAppVersion', () => {
  it('formats semver with a 7-char lowercase short SHA', () => {
    expect(formatAppVersion('0.1.0', '88d896d1234567890')).toBe('v0.1.0+88d896d')
    expect(formatAppVersion('0.1.0', '  88D896DFA12\n')).toBe('v0.1.0+88d896d')
  })

  it('strips a leading v and surrounding whitespace from version', () => {
    expect(formatAppVersion(' v0.1.0 ', '88d896d')).toBe('v0.1.0+88d896d')
    expect(formatAppVersion('v0.2.0')).toBe('v0.2.0')
  })

  it('omits the SHA suffix when SHA is missing, blank, or non-hex', () => {
    expect(formatAppVersion('0.1.0')).toBe('v0.1.0')
    expect(formatAppVersion('0.1.0', '')).toBe('v0.1.0')
    expect(formatAppVersion('0.1.0', '   ')).toBe('v0.1.0')
    expect(formatAppVersion('0.1.0', 'unknown')).toBe('v0.1.0')
  })

  it('exposes valid Vite define globals in test runtime', () => {
    expect(__APP_VERSION__).toMatch(/^\d+\.\d+\.\d+/)
    expect(__APP_COMMIT_SHA__).toMatch(/^([0-9a-f]{7})?$/)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- --run tests/appVersion.test.ts`
Expected: FAIL because `../src/core/appVersion` does not exist and `__APP_VERSION__` / `__APP_COMMIT_SHA__` are undefined.

- [ ] **Step 3: Implement `src/core/appVersion.ts`**

Export `formatAppVersion(version: string, commitSha?: string): string`:
- Trim `version`, strip a single leading `v` if present (`/^v/`), prefix with `v`.
- Normalize `commitSha`: trim, lowercase, and take the first 7 chars when the trimmed string matches `/^[0-9a-f]{7,}$/`; otherwise treat it as empty (`""`).
- If the normalized SHA is non-empty, return `${normalizedVersion}+${shortSha}`; else return `normalizedVersion`.
- Zero DOM, `window`, or React imports.

- [ ] **Step 4: Declare globals in `src/vite-env.d.ts` and inject them in `vite.config.ts`**

In `src/vite-env.d.ts`, keep `/// <reference types="vite/client" />` and add:
```ts
declare const __APP_VERSION__: string
declare const __APP_COMMIT_SHA__: string
```

In `vite.config.ts` (keep SHA resolution local to `vite.config.ts` so `tsconfig.node.json` stays scoped to `vite.config.ts`):
- Read `version` from `package.json` via `JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version`.
- Define `resolveCommitSha(): string`:
  1. Check `process.env.VERCEL_GIT_COMMIT_SHA`, then `process.env.GITHUB_SHA`, then `execSync('git rev-parse --short=7 HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })` inside `try/catch` (returning `''` on failure).
  2. Trim, lowercase, and return the first 7 characters only if the value matches `/^[0-9a-f]{7,}$/`; otherwise `''`.
- Add top-level `define` (outside the non-test `VitePWA` conditional so Vitest also receives them):
```ts
define: {
  __APP_VERSION__: JSON.stringify(appVersion),
  __APP_COMMIT_SHA__: JSON.stringify(appCommitSha),
},
```

- [ ] **Step 5: Run `tests/appVersion.test.ts` to verify it passes**

Run: `npm test -- --run tests/appVersion.test.ts`
Expected: PASS (4 passed).

- [ ] **Step 6: Commit Task 1**

```bash
git add src/core/appVersion.ts src/vite-env.d.ts vite.config.ts tests/appVersion.test.ts
git commit -m "feat(build): inject app version and commit SHA via Vite define"
```

---

### Task 2: Subtle Version Badge in `EditorView` Footer

**Files:**
- Modify: `src/components/EditorView.tsx:1-20` and `src/components/EditorView.tsx:345-353`
- Modify: `src/styles/app.css:365-415`
- Test: `tests/editorView.test.tsx`

**Interfaces:**
- Consumes: `formatAppVersion(version: string, commitSha?: string): string`, `__APP_VERSION__`, `__APP_COMMIT_SHA__`

- [ ] **Step 1: Write failing test in `tests/editorView.test.tsx`**

Import `formatAppVersion` from `'../src/core/appVersion'` and add a test inside `describe('Editor flow (outside-in)', ...)`:

```tsx
  it('shows the build version in the editor footer and hides it in the prompter view', async () => {
    const fake = createFakeSpeechProvider()
    const expectedVersion = formatAppVersion(__APP_VERSION__, __APP_COMMIT_SHA__)
    const screen = await mount(<App speechProvider={fake.provider} />)

    const versionBadge = screen.getByText(expectedVersion)
    await expect.element(versionBadge).toBeVisible()
    await expect
      .element(versionBadge)
      .toHaveAttribute('title', `Versión de la compilación: ${expectedVersion}`)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Hola mundo')
    await userEvent.click(screen.getByRole('button', { name: /Iniciar Prompter/i }))

    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()
    await expect.element(screen.getByText(expectedVersion)).not.toBeInTheDocument()
  })
```

- [ ] **Step 2: Run `tests/editorView.test.tsx` to verify it fails**

Run: `npm test -- --run tests/editorView.test.tsx`
Expected: FAIL because the version text is not rendered in `EditorView`.

- [ ] **Step 3: Render `.editor-version` inside `.editor-footer` in `src/components/EditorView.tsx`**

- Import `formatAppVersion` from `'../core/appVersion'`.
- Compute `const versionLabel = formatAppVersion(__APP_VERSION__, __APP_COMMIT_SHA__);` (module-level constant or inside component).
- Update `.editor-footer` to keep `Guardado automático local` on the left and group `#script-editor-hint` with the subtle version label on the right:
```tsx
      <footer className="editor-footer">
        <span>Guardado automático local</span>
        <div className="editor-footer-meta">
          <span id="script-editor-hint">Atajo: ⌘ / Ctrl + Enter para iniciar</span>
          <span
            className="editor-version"
            title={`Versión de la compilación: ${versionLabel}`}
          >
            {versionLabel}
          </span>
        </div>
      </footer>
```

- [ ] **Step 4: Add styles for `.editor-footer-meta` and `.editor-version` in `src/styles/app.css`**

- `.editor-footer-meta`: `display: inline-flex; flex-wrap: wrap; align-items: center; gap: 12px;`
- `.editor-version`: `font-family: var(--font-mono); font-size: 0.78rem; color: var(--text-muted); font-variant-numeric: tabular-nums;`
- Inside `@container editor (inline-size <= 30rem)`: stack `.editor-footer-meta` cleanly (`display: flex; flex-direction: column; align-items: flex-start; gap: 4px;`).

- [ ] **Step 5: Run `tests/editorView.test.tsx` to verify it passes**

Run: `npm test -- --run tests/editorView.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit Task 2**

```bash
git add src/components/EditorView.tsx src/styles/app.css tests/editorView.test.tsx
git commit -m "feat(editor): show build version badge in footer"
```

---

### Task 3: `release-please` Configuration, Workflow & Full Verification

**Files:**
- Create: `release-please-config.json`
- Create: `.release-please-manifest.json`
- Create: `.github/workflows/release.yml`

**Interfaces:**
- Produces: GitHub Actions `release` workflow on `main` maintaining semver bumps in `package.json`, `.release-please-manifest.json`, and `CHANGELOG.md`.

- [ ] **Step 1: Create `release-please-config.json`**

Mirror `/Users/alex/Dev/pepito/release-please-config.json`:
```json
{
  "$schema": "https://raw.githubusercontent.com/googleapis/release-please/main/schemas/config.json",
  "packages": {
    ".": {
      "release-type": "node",
      "changelog-path": "CHANGELOG.md",
      "include-component-in-tag": false,
      "bump-minor-pre-major": true,
      "bump-patch-for-minor-pre-major": false
    }
  }
}
```

- [ ] **Step 2: Create `.release-please-manifest.json`**

Align with current `package.json` `"version": "0.1.0"`:
```json
{
  ".": "0.1.0"
}
```

- [ ] **Step 3: Create `.github/workflows/release.yml`**

Single `release` job (no `publish` job), adapted from `/Users/alex/Dev/pepito/.github/workflows/release.yml` for `main`:
- `name: release`
- `on: push: branches: [main]`
- Workflow-level `permissions: contents: read`
- Job `release`: `runs-on: ubuntu-latest`, `timeout-minutes: 10`, job-level `permissions: { contents: write, pull-requests: write, issues: write }`
- Step: `uses: googleapis/release-please-action@45996ed1f6d02564a971a2fa1b5860e934307cf7 # v5.0.0` with `id: release`
- Brief comment noting that tags/PRs created with `GITHUB_TOKEN` do not trigger other workflows automatically (matching `.github/workflows/nvmrc.yml`).

- [ ] **Step 4: Validate JSON/YAML syntax and run full repo checks**

Run:
```bash
node -e "JSON.parse(require('fs').readFileSync('release-please-config.json','utf8')); JSON.parse(require('fs').readFileSync('.release-please-manifest.json','utf8')); console.log('JSON OK')"
ruby -ryaml -e "YAML.load_file('.github/workflows/release.yml'); puts 'YAML OK'"
npm run lint && npm run build && npm test -- --run
```
Expected: `JSON OK`, `YAML OK`, zero lint errors, clean TypeScript + Vite build (with `dist/` built), and all Vitest suites passing.

- [ ] **Step 5: Commit Task 3**

```bash
git add release-please-config.json .release-please-manifest.json .github/workflows/release.yml
git commit -m "chore(release): add release-please workflow and config"
```
