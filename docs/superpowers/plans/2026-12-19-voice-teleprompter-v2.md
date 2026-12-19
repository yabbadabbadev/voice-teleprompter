# Voice Teleprompter v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align `voice-teleprompter` with `/Users/alex/Dev/react-boilerplate` (Node 26.15.1 LTS, Vite 8, TS 7, Oxlint, Prettier, GitHub Actions), adopt outside-in testing with `@yabbadabbadev/pepito` in Vitest Browser Mode, make the app responsive and accessible per Modern Web Guidance, add a native `<dialog>` ES-ISO visual keyboard shortcuts modal, and ship an installable offline-capable PWA.

**Architecture:** Five vertical, independently reviewable slices executed in isolated Orca child worktrees (`--parent-worktree current`) and stacked/sequential PRs. Pure domain logic stays in `src/core/`, browser speech stays in `src/speech/`, UI flows are tested outside-in from `<App />` in Playwright Chromium via `pepito`, and PWA Service Worker generation is disabled in Vitest mode so it never conflicts with MSW.

**Tech Stack:** React 19.3+, TypeScript ~7.0.2, Vite 8, Oxlint, Prettier, Vitest 5 (Browser Mode + Playwright Chromium), `@yabbadabbadev/pepito`, MSW 3, `vite-plugin-pwa`, plain CSS with custom properties + `@container` queries.

**Spec:** `docs/superpowers/specs/2026-12-19-voice-teleprompter-v2-design.md`

## Global Constraints

- Pin `.nvmrc` to `26.15.1` (latest Node.js LTS, fixing recent Node CVE).
- `src/core/` must remain pure TypeScript with zero DOM, `window`, or React dependencies.
- All `SpeechRecognition` / `webkitSpeechRecognition` code stays strictly inside `src/speech/`.
- Zero UI component library or CSS framework; plain CSS with custom properties.
- Native `<dialog>` modal MUST NOT add `role="dialog"`, `aria-modal`, manual focus trap, or `overflow: hidden` on `html`/`body`.
- `vite-plugin-pwa` MUST be disabled when `process.env.VITEST` is truthy so it never interferes with `public/mockServiceWorker.js`.
- Every slice must pass `npm run lint && npm run build && npm test -- --run` before commit.

## Review Focus

1. **`Esc` key collision in `PrompterView`:** Pressing `Esc` while `KeyboardShortcutsModal` is open must close only the modal and NEVER exit `PrompterView` back to `EditorView` (pinned in Slice 4 tests).
2. **Typing `?` inside `<textarea>`:** Pressing `?` while focused in the editor `<textarea>` must type `?` normally and NEVER open the shortcuts modal (pinned in Slice 4 tests).
3. **PWA SW vs. MSW collision in Vitest:** Running `npm test -- --run` after adding `vite-plugin-pwa` must still intercept cleanly via `public/mockServiceWorker.js` with zero SW registration errors (pinned in Slice 5 verification).
4. **Narrow `320px` viewport & coarse touch targets:** Neither `EditorView`, `PrompterHud`, nor `KeyboardShortcutsModal` may cause horizontal page overflow (`document.documentElement.scrollWidth <= window.innerWidth`) at `320px` width (pinned in Slice 3 & Slice 4 tests).
5. **Safari `closedby="any"` fallback:** Clicking outside the `<dialog>` bounding rect (press + release outside) must close the modal even when `closedBy` is absent, while dragging text selection from inside to outside must NOT close it (pinned in Slice 4 tests).

---

### Task 1 (Slice 1): Boilerplate Alignment, Node 26.15.1 LTS & GitHub Workflows

**Files:**
- Create: `.nvmrc`
- Create: `.oxlintrc.json`
- Create: `.prettierrc`
- Create: `tsconfig.app.json`
- Create: `tsconfig.node.json`
- Create: `.github/CODEOWNERS`
- Create: `.github/dependabot.yml`
- Create: `.github/workflows/pr.yml`
- Create: `.github/workflows/nvmrc.yml`
- Create: `.github/workflows/dependabot-automerge.yml`
- Modify: `package.json`
- Modify: `tsconfig.json`
- Modify: `AGENTS.md` (update Commands section to include `npm run lint` and `npm test -- --run`)

**Interfaces:**
- Produces: standardized toolchain (`npm run lint`, `npm run build`, `npm test -- --run`), `.nvmrc` = `26.15.1`, project-referenced `tsconfig.{json,app.json,node.json}`, and GitHub CI workflows matching `/Users/alex/Dev/react-boilerplate`.

- [ ] **Step 1: Add `.nvmrc`, linter/formatter configs, and TypeScript project references**

Create `.nvmrc` containing `26.15.1`.
Create `.oxlintrc.json`, `.prettierrc`, `tsconfig.json`, `tsconfig.app.json`, and `tsconfig.node.json` matching `/Users/alex/Dev/react-boilerplate` (ensuring `tsconfig.app.json` includes `["src", "tests"]` so tests are type-checked by `tsc -b`).

- [ ] **Step 2: Upgrade `package.json` build/lint toolchain and scripts**

Update `package.json`:
- Scripts: `"dev": "vite"`, `"test": "vitest"`, `"build": "tsc -b && vite build"`, `"lint": "oxlint ."`, `"preview": "vite preview"`.
- Upgrade `react`, `react-dom`, `@types/react`, `@types/react-dom`, `vite` (`^8.3.2`), `@vitejs/plugin-react` (`^6.1.2`), `typescript` (`~7.0.2`), and add `oxlint` (`^1.82.0`), `prettier` (`^3.9.8`).
- Keep existing Vitest/jsdom test dependencies untouched until Slice 2 so Slice 1 stays cleanly focused and green.

- [ ] **Step 3: Add `.github/` files matching `react-boilerplate`**

Create `.github/CODEOWNERS` (`* @yabbadabbadev`), `.github/dependabot.yml`, `.github/workflows/nvmrc.yml`, `.github/workflows/dependabot-automerge.yml`, and `.github/workflows/pr.yml` (Node from `.nvmrc`, `npm ci`, `npm run lint`, `npm run build`, `npm test -- --run`; omit the MSW check step until Slice 2 introduces `public/mockServiceWorker.js`).

- [ ] **Step 4: Fix any TypeScript 7 / Oxlint findings in existing source & tests**

Run `npm ci` (or `npm install`), then run `npm run lint && npm run build && npm test -- --run`. Fix any strict TS7 (`verbatimModuleSyntax`, `erasableSyntaxOnly`, etc.) or Oxlint issues without altering behavior.

- [ ] **Step 5: Verify and commit**

Run: `npm run lint && npm run build && npm test -- --run`
Expected: 0 lint errors, clean build, all existing tests PASS.

```bash
git add -A
git commit -m "chore: align repo toolchain and CI workflows with react-boilerplate (Node 26.15.1)"
```

---

### Task 2 (Slice 2): Outside-In Testing with `@yabbadabbadev/pepito` (Vitest Browser Mode)

**Files:**
- Create: `src/mocks/handlers.ts`
- Create: `vitest.setup.ts`
- Create: `public/mockServiceWorker.js` (generated via `npx msw init public --save`)
- Create: `tests/helpers/fakeSpeechProvider.ts`
- Modify: `package.json` (swap `jsdom` + `@testing-library/*` for `@yabbadabbadev/pepito`, `msw`, `vitest` 5, `@vitest/browser`, `@vitest/browser-playwright`, `playwright`, `vitest-browser-react`)
- Modify: `vite.config.ts` (enable Vitest Browser Mode with Playwright Chromium + `setupFiles: ['./vitest.setup.ts']`)
- Modify: `tsconfig.app.json` (include `vitest.setup.ts`)
- Modify: `.github/workflows/pr.yml` (add MSW worker version check + `npx playwright install chromium`)
- Delete: `tests/setup.ts`
- Rewrite: `tests/editorView.test.tsx` and `tests/prompterFlow.test.tsx` as outside-in `pepito` tests mounting `<App />`
- Verify/Update: `tests/alignmentEngine.test.ts`, `tests/scriptParser.test.ts`, `tests/spanishNormalizer.test.ts`, `tests/persistence.test.ts`, `tests/webSpeechProvider.test.ts`, `tests/smoke.test.ts`

**Interfaces:**
- Produces: `mount(<App speechProvider={...} />)` browser test harness via `@yabbadabbadev/pepito/react`, `createFakeSpeechProvider()` test double in `tests/helpers/fakeSpeechProvider.ts` implementing `SpeechProvider` (`src/core/types.ts`) with helper methods `emitTranscript(event)`, `emitStatus(status, error?)`, `getLang()`, `getStartCount()`, `getStopCount()`.

- [ ] **Step 1: Swap dependencies and initialize MSW worker**

Remove `jsdom`, `@testing-library/jest-dom`, `@testing-library/react`, `@testing-library/user-event`.
Install `@yabbadabbadev/pepito`, `msw`, `vitest`, `@vitest/browser`, `@vitest/browser-playwright`, `playwright`, `vitest-browser-react` matching `react-boilerplate` versions.
Run `npx msw init public --save` and ensure Chromium is installed (`npx playwright install chromium`).

- [ ] **Step 2: Configure `vitest.setup.ts`, `src/mocks/handlers.ts`, `vite.config.ts`, and `pr.yml`**

- `src/mocks/handlers.ts`: export `handlers = []`.
- `vitest.setup.ts`: call `setupNetwork(handlers)` from `@yabbadabbadev/pepito`.
- `vite.config.ts`: configure `test.browser` (`enabled: true`, `provider: playwright()`, `instances: [{ browser: 'chromium', headless: true }]`), `setupFiles: ['./vitest.setup.ts']`, `globals: true`, `css: true`.
- `.github/workflows/pr.yml`: add the `Service worker matches the installed msw` check and `npx playwright install chromium` step from `react-boilerplate`.

- [ ] **Step 3: Create `tests/helpers/fakeSpeechProvider.ts` and write outside-in `pepito` tests**

Rewrite `tests/editorView.test.tsx` and `tests/prompterFlow.test.tsx` using `mount` from `@yabbadabbadev/pepito/react` and `userEvent` from `vitest/browser`:
- Editor flow: typing a multi-block Spanish script updates live block/word counts, persists in `localStorage` across remounts, enables `Iniciar Prompter`, and supports `Ctrl+Enter` / `Meta+Enter`.
- Prompter flow: mounting `<App speechProvider={fake} />`, starting prompter, emitting Spanish transcripts advances the active word in real DOM, clicking a word re-anchors cursor, `Space` pauses/resumes, `R` restarts block, `S` toggles auto-scroll, `M` toggles mirror, `D` opens Debug Drawer, `+/-` adjusts font size, `Esc` returns to editor, and unsupported/error speech states show fallback notice.

- [ ] **Step 4: Run full suite in real Chromium and verify all tests pass**

Run: `npm run lint && npm run build && npm test -- --run`
Expected: All unit + outside-in browser tests PASS in Chromium with zero unhandled warnings.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "test: migrate to Vitest browser mode and outside-in testing with pepito"
```

---

### Task 3 (Slice 3): Responsive & Accessible UI (Modern Web Guidance)

**Files:**
- Modify: `index.html` (`viewport-fit=cover`)
- Modify: `src/App.tsx` (dynamic `document.title` per mode)
- Modify: `src/components/EditorView.tsx` (explicit `<label htmlFor="script-editor">`, `aria-describedby` for stats/hint)
- Modify: `src/components/PrompterView.tsx` (visually hidden `<h1>` for Prompter view, `scroll-padding-top` alignment)
- Modify: `src/components/PrompterHud.tsx` (explicit `<label htmlFor>` + `id` for range sliders, grouped toolbar controls for container responsiveness)
- Modify: `src/styles/tokens.css` (`--target-size`, focus ring tokens)
- Modify: `src/styles/app.css` (`100dvh`, `@container` queries, safe-area insets, `scroll-padding-top`, `:focus-visible`, `prefers-reduced-motion`, `.visually-hidden`, `text-wrap: balance/pretty`)
- Test: `tests/responsiveAccessibility.test.tsx` (outside-in `pepito` browser tests)

**Interfaces:**
- Consumes: `mount` from `@yabbadabbadev/pepito/react`, `page.viewport(width, height)` from `vitest/browser`.
- Produces: `.visually-hidden` utility class, `--target-size` CSS custom property (`24px` fine / `44px` coarse), responsive `@container` layout rules for Editor & Prompter HUD.

- [ ] **Step 1: Write failing outside-in accessibility & responsive tests**

In `tests/responsiveAccessibility.test.tsx`, write browser tests verifying:
1. `document.title` updates from `Editor | Voice Teleprompter` to `Prompter | Voice Teleprompter` when starting the prompter and reverts on exit.
2. Editor textarea and Prompter range sliders have programmatic `<label>` associations (`getByLabelText(...)`).
3. At `320x568` mobile viewport (`await page.viewport(320, 568)`), both `EditorView` and `PrompterView` render with zero horizontal page overflow (`document.documentElement.scrollWidth <= window.innerWidth`).
4. All interactive buttons in Editor and Prompter HUD meet `>= 24px` minimum bounding box dimensions (`getBoundingClientRect().width >= 24 && height >= 24`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run tests/responsiveAccessibility.test.tsx`
Expected: FAIL (title static, `320px` overflow or missing label/heading assertions).

- [ ] **Step 3: Implement responsive & accessible markup and CSS per Modern Web Guidance**

- `index.html`: add `viewport-fit=cover` to viewport meta.
- `src/App.tsx`: `useEffect` setting `document.title` based on `mode`.
- `src/components/EditorView.tsx` & `PrompterHud.tsx` & `PrompterView.tsx`: add explicit `for`/`id` labels, visually-hidden `<h1>` in `PrompterView`, semantic `<nav>`/`role="toolbar"` or grouped HUD controls without redundant ARIA.
- `src/styles/app.css` & `tokens.css`:
  - Replace `100vh` with `100dvh`.
  - Add `.visually-hidden:where(:not(:focus-within, :active))` utility.
  - Add `:focus-visible` outlines (`outline: 2px solid var(--accent-primary); outline-offset: 2px;`) and remove bare `outline: none`.
  - Add `--target-size: 24px` (`44px` under `@media (pointer: coarse)`).
  - Add `@container` rules for `.editor-view` and `.prompter-hud`, `env(safe-area-inset-*)` padding, `scroll-padding-top` on `.prompter-scroll`, `text-wrap: balance` on headings, `text-wrap: pretty` on body copy, and `@media (prefers-reduced-motion: reduce)`.

- [ ] **Step 4: Run tests and verify full suite passes**

Run: `npm run lint && npm run build && npm test -- --run`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(a11y): make editor and prompter responsive and accessible per modern web guidance"
```

---

### Task 4 (Slice 4): Visual ES-ISO Keyboard Shortcuts Modal (`<dialog>`)

**Files:**
- Create: `src/data/shortcuts.ts`
- Create: `src/components/KeyboardShortcutsModal.tsx`
- Modify: `src/App.tsx` (hold `shortcutsOpen` state, global `?` shortcut outside editable targets, render `<KeyboardShortcutsModal />`)
- Modify: `src/components/EditorView.tsx` (add `?` button in header actions to open shortcuts modal)
- Modify: `src/components/PrompterHud.tsx` (remove old `hud-shortcuts-popover`, call `onOpenShortcuts` prop on `?` button)
- Modify: `src/components/PrompterView.tsx` (accept `shortcutsOpen` + `onOpenShortcuts`; suppress global prompter `keydown` shortcuts including `Esc` while `shortcutsOpen` is true)
- Modify: `src/styles/app.css` (native `dialog[open]`, `dialog:modal`, `dialog::backdrop`, ES-ISO keyboard grid styles, responsive scrollable keyboard region)
- Test: `tests/keyboardShortcutsModal.test.tsx` (outside-in `pepito` browser tests)

**Interfaces:**
- Produces:
  - `export interface ShortcutDefinition { id: string; keyLabel: string; keyCode: string; action: string; scope: 'editor' | 'prompter' | 'global'; }` in `src/data/shortcuts.ts`
  - `export const SHORTCUTS: readonly ShortcutDefinition[]` in `src/data/shortcuts.ts`
  - `export function KeyboardShortcutsModal({ open, onClose, activeScope }: KeyboardShortcutsModalProps)` in `src/components/KeyboardShortcutsModal.tsx`

- [ ] **Step 1: Write failing outside-in tests for the visual keyboard modal**

In `tests/keyboardShortcutsModal.test.tsx`, test via `mount(<App speechProvider={fake} />)`:
1. Clicking `?` in `EditorView` opens a native `<dialog>` (`open` attribute present, `h1` heading `Atajos de teclado`, no redundant `role="dialog"` attribute).
2. Typing `?` inside the editor `<textarea>` inserts `?` into the script and does **not** open the modal.
3. Inside `PrompterView`, clicking `?` (or pressing `?`) opens the modal; pressing `Esc` closes the modal and keeps the user inside `PrompterView` (does NOT exit to Editor).
4. Visual ES-ISO keyboard renders highlighted interactive buttons for bound keys (including `Esc`, `R`, `S`, `D`, `M`, `Espacio`, `↑`, `↓`, `+`, `-`, `Enter`, `?`) and displays `Ñ` in the ES-ISO layout; clicking/focusing a bound key updates the selected-key detail area.
5. Light dismiss (clicking outside the dialog rect) closes the modal and returns focus cleanly; dragging from inside to outside does NOT close it.
6. At `320x568` mobile viewport, opening the modal causes zero page-level horizontal overflow.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run tests/keyboardShortcutsModal.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `src/data/shortcuts.ts`, `KeyboardShortcutsModal.tsx`, and wire into App/Editor/Prompter**

- `KeyboardShortcutsModal`:
  - Sync `open` prop with `dialogRef.current.showModal()` / `dialogRef.current.close()` and listen to native `close` event to notify `onClose()`.
  - Set `closedby="any"` (cast attribute cleanly for React/TS if needed) + add `pointerdown`/`pointerup` outside-rect fallback when `!('closedBy' in HTMLDialogElement.prototype)`.
  - Render `<h1 id={titleId}>Atajos de teclado</h1>`, visible close `<button type="button">` with `autofocus`, interactive ES-ISO keyboard diagram inside `<div className="keyboard-diagram-scroll" tabIndex={0} role="region" aria-label="Diagrama de teclado ES-ISO">`, live detail callout for the currently focused/selected key, and a compact `<dl>` summary list.
- CSS:
  - `dialog:modal { overscroll-behavior: contain; }` and `dialog::backdrop { overflow: hidden; overscroll-behavior: contain; }`.
  - Scope layout rules under `dialog.shortcuts-modal[open]`.
- `PrompterView`: when `shortcutsOpen` is true, return early in the `window` `keydown` handler so `Esc` closes only the modal.

- [ ] **Step 4: Run tests and verify full suite passes**

Run: `npm run lint && npm run build && npm test -- --run`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(ui): add native dialog modal with ES-ISO visual keyboard diagram"
```

---

### Task 5 (Slice 5): Installable PWA & Offline App Shell

**Files:**
- Create: `public/icons/icon.svg`
- Create: `public/icons/icon-192.png`
- Create: `public/icons/icon-512.png`
- Create: `public/icons/icon-maskable-512.png`
- Create: `src/hooks/useOnlineStatus.ts`
- Modify: `package.json` (add `vite-plugin-pwa` devDependency)
- Modify: `vite.config.ts` (add `VitePWA(...)` enabled only when `!process.env.VITEST`)
- Modify: `index.html` (`theme-color`, favicon, apple-touch-icon)
- Modify: `src/components/EditorView.tsx` & `src/components/PrompterView.tsx` (subtle offline indicator when `!isOnline`)
- Test: `tests/pwaOffline.test.tsx` (outside-in `pepito` browser tests for offline indicator + build artifact verification)

**Interfaces:**
- Produces: `export function useOnlineStatus(): boolean` in `src/hooks/useOnlineStatus.ts`; production build outputs `dist/manifest.webmanifest` and `dist/sw.js` with precached app shell assets.

- [ ] **Step 1: Write failing test for offline status indicator**

In `tests/pwaOffline.test.tsx`, test via `mount(<App speechProvider={fake} />)`:
- Dispatching `window.dispatchEvent(new Event('offline'))` displays an accessible offline status message (`Sin conexión`) in Editor and Prompter while keeping editing and auto-scroll functional; dispatching `online` clears the offline notice.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --run tests/pwaOffline.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Install `vite-plugin-pwa`, generate icons, configure manifest/SW, and implement `useOnlineStatus`**

- Add `vite-plugin-pwa` to `devDependencies`.
- Generate dark-theme SVG + PNG icons (`192x192`, `512x512`, `512x512` maskable) in `public/icons/`.
- Configure `VitePWA` in `vite.config.ts` guarded by `!process.env.VITEST`:
  - `registerType: 'autoUpdate'`
  - `manifest`: `name: 'Voice Teleprompter'`, `short_name: 'Teleprompter'`, `lang: 'es'`, `display: 'standalone'`, `theme_color: '#0a0a0a'`, `background_color: '#0a0a0a'`, `start_url: '/'`, `scope: '/'`, icons array.
  - `workbox`: `globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}']`, `navigateFallback: 'index.html'`.
- Update `index.html` with `<meta name="theme-color" content="#0a0a0a" />` and icon links.
- Implement `useOnlineStatus()` and wire subtle offline badge/notice in `EditorView` and `PrompterView`.

- [ ] **Step 4: Verify lint, production PWA build artifacts, and full browser test suite**

Run: `npm run lint && npm run build && ls -la dist/manifest.webmanifest dist/sw.js && npm test -- --run`
Expected: `dist/manifest.webmanifest` and `dist/sw.js` exist; all Vitest Browser Mode + `pepito` tests PASS with zero MSW/SW conflict.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(pwa): add web app manifest, icons, offline app shell, and offline indicator"
```
