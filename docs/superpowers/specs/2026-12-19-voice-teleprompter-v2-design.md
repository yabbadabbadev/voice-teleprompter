# Voice Teleprompter v2 — Design Spec

**Date:** 2026-12-19
**Repository:** `yabbadabbadev/voice-teleprompter` (deployed at `https://voice-teleprompter-nine.vercel.app`)
**Status:** Approved for planning (design decisions confirmed by user)

## 1. Intent & Why

v1 delivered a working 100% client-side Spanish voice-following teleprompter for desktop Chrome (OBS + FaceTime HD workflow). v2 hardens the repository, testing methodology, UX, accessibility, and offline installability so it matches the author's production React template (`/Users/alex/Dev/react-boilerplate`) and works reliably across desktop, tablet, and mobile form factors:

1. **Repo & CI parity with `react-boilerplate`:** modern Vite 8 + TypeScript 7 + Oxlint + Prettier + GitHub Actions (`pr.yml`, `nvmrc.yml`, `dependabot-automerge.yml`, `dependabot.yml`, `CODEOWNERS`), pinning `.nvmrc` to the latest Node.js LTS (**`26.15.1`**, Lithium, 2026-12-17) to remediate the recent Node CVE.
2. **Outside-in testing with `@yabbadabbadev/pepito`:** replace `jsdom` + `@testing-library/react` with Vitest Browser Mode (Playwright Chromium) + `pepito`, testing user-visible flows outside-in from `<App />` in a real browser while keeping fast pure unit tests for `src/core/`.
3. **Responsive & accessible UI (`modern-web-guidance`):** adapt Editor, Prompter, HUD, and Debug Drawer down to `320px` viewports and coarse touch pointers, using native semantics, `:focus-visible`, `dvh`, `@container` queries, safe-area insets, and `prefers-reduced-motion`.
4. **Visual keyboard shortcuts modal:** replace the small HUD popover with a native `<dialog>` modal accessible from both Editor and Prompter (`?` button and `?` shortcut) displaying an interactive ES-ISO keyboard diagram highlighting every bound key and its action.
5. **Installable PWA with offline app shell:** manifest, icons, `theme-color`, and automatic Workbox precaching via `vite-plugin-pwa` (disabled during Vitest runs so it never clashes with MSW's `mockServiceWorker.js`).
6. **Backlog tracking (v3):** record drag-and-drop document upload into the editor textarea as a separate GitHub issue outside the v2 `feature-plan`.

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Keep `src/core/` 100% pure TypeScript with zero DOM, `window`, or React imports.
- Keep `SpeechRecognition` / `webkitSpeechRecognition` strictly isolated inside `src/speech/`.
- Pin `.nvmrc` to `26.15.1` (latest Node.js LTS) and automate future LTS bumps via `nvmrc.yml`.
- Run all tests in Vitest Browser Mode (Playwright Chromium) using `mount()` from `@yabbadabbadev/pepito/react` for outside-in UI tests and `setupNetwork(handlers)` in `vitest.setup.ts`.
- Ensure zero horizontal page overflow at `320px` width, `>= 24px` (fine) / `>= 44px` (coarse) target sizes, visible `:focus-visible` outlines, dynamic `document.title` per view, and WCAG-compliant `<dialog>` modal behavior.
- Ship an installable PWA that loads and edits scripts + runs manual/auto-scroll prompter 100% offline.

### Non-Goals
- No backend, user accounts, or cloud sync.
- No drag-and-drop file upload implementation in v2 (tracked as a standalone GitHub backlog issue for v3).
- No offline speech recognition engine (Web Speech API in Chrome still requires network; the app must clearly indicate offline status while keeping editor + manual/auto-scroll fully usable).
- No UI component library or CSS framework (keep plain CSS with custom properties).

### Anti-Goals
- Never break `mockServiceWorker.js` in Vitest browser tests with the PWA Service Worker.
- Never add redundant `role="dialog"`, `aria-modal`, manual focus traps, or `overflow: hidden` on `html`/`body` for the native `<dialog>`.
- Never let pressing `Esc` while the keyboard modal is open exit `PrompterView` back to `EditorView`.
- Never flood keyboard Tab order with hundreds of individual word tab stops in `PrompterView`.

## 3. Approaches Considered & Decisions

### A. Keyboard Shortcuts Modal
- **Option 1 (Chosen):** Native `<dialog>` modal (`showModal()`, `closedby="any"` + pointer fallback for Safari) accessible from **both** `EditorView` and `PrompterView` via a `?` button and `?` key (when not typing in an editable target), showing a compact **ES-ISO** keyboard diagram with highlighted active keys, contextual badges (`Editor` / `Prompter`), hover/focus/click inspection, and an accessible summary list for screen readers & very narrow screens.
- **Option 2 (Rejected):** Prompter-only modal or ANSI-only layout. Rejected because `EditorView` also has shortcuts (`⌘/Ctrl + Enter`, `?`), and the app is Spanish-first (`es-ES`), where ES-ISO (`Ñ`, L-shaped `Enter`) matches users' keyboards.

### B. PWA Service Worker Strategy
- **Option 1 (Chosen):** `vite-plugin-pwa` with Workbox `generateSW` (`registerType: 'autoUpdate'`), precaching Vite's hashed build assets, explicitly disabled when `process.env.VITEST` is truthy (`mode === 'test'`) so it never conflicts with MSW's `public/mockServiceWorker.js`.
- **Option 2 (Rejected):** Hand-rolled Service Worker caching `/index.html` and assets manually. Rejected because Vite hashes filenames on every Vercel deploy; manual cache lists easily go stale and break updates.

### C. Testing & Boilerplate Parity
- **Option 1 (Chosen):** Full alignment with `/Users/alex/Dev/react-boilerplate`: single Vitest Browser Mode runner (Playwright Chromium), `@yabbadabbadev/pepito` + `msw` (`setupNetwork([])`), `oxlint`, `prettier`, Vite 8, TypeScript 7, `.nvmrc` (`26.15.1`), `tsconfig.app.json` + `tsconfig.node.json`, `CODEOWNERS` (`* @yabbadabbadev`), `dependabot.yml`, and workflows (`pr.yml`, `nvmrc.yml`, `dependabot-automerge.yml`). UI tests are rewritten outside-in mounting `<App speechProvider={fakeProvider} />`, while `src/core/` unit tests remain pure and fast inside the same Vitest runner.
- **Option 2 (Rejected):** Dual Vitest workspace (Node for `src/core/` + Browser for UI). Rejected to keep configuration identical to `react-boilerplate` and avoid maintaining two test environments.

## 4. Technical Design by Slice

### Slice 1 — Boilerplate Alignment, Node LTS & CI
- Pin `.nvmrc` to `26.15.1`.
- Align `package.json` scripts (`dev`, `build`, `test`, `lint`, `preview`) and upgrade toolchain to match `react-boilerplate`: React 19.3+, Vite 8, `@vitejs/plugin-react` 6, TypeScript `~7.0.2`, `oxlint`, `prettier`.
- Add `.oxlintrc.json`, `.prettierrc`, `tsconfig.json` (project references), `tsconfig.app.json`, `tsconfig.node.json` (including `tests` / `vitest.setup.ts` so `tsc -b` type-checks tests and sees `pepito` matchers).
- Add `.github/CODEOWNERS` (`* @yabbadabbadev`), `.github/dependabot.yml`, and `.github/workflows/{pr.yml, nvmrc.yml, dependabot-automerge.yml}`.
- Note on `pr.yml`: `npm run lint`, `npm run build`, `npm test -- --run` (plus the MSW worker version check once Slice 2 adds `public/mockServiceWorker.js`).

### Slice 2 — Outside-In Testing with `pepito` (Vitest Browser Mode)
- Remove `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`.
- Install `@yabbadabbadev/pepito`, `msw`, `vitest` 5, `@vitest/browser`, `@vitest/browser-playwright`, `playwright`, `vitest-browser-react`.
- Run `npx msw init public --save` to generate `public/mockServiceWorker.js` and add `src/mocks/handlers.ts` (empty array `[]` for now) + `vitest.setup.ts` (`setupNetwork(handlers)`).
- Configure `vite.config.ts` with `test.browser` (`playwright()`, Chromium headless), `setupFiles: ['./vitest.setup.ts']`, `globals: true`, `css: true`.
- Rewrite UI tests outside-in using `mount(<App speechProvider={fake} />)` from `@yabbadabbadev/pepito/react` and real browser interactions (`page.getByRole(...)`, `userEvent.keyboard(...)`, `expect.element(...)`):
  - Editor → Prompter flow, persistence across remounts, voice transcript alignment, manual re-anchor, auto-scroll, mirror, debug drawer, keyboard shortcuts.
- Keep pure unit tests for `src/core/` (`spanishNormalizer`, `scriptParser`, `alignmentEngine`) and `src/speech/webSpeechProvider.ts` running cleanly under Vitest Browser Mode.

### Slice 3 — Responsive & Accessible UI (`modern-web-guidance`)
- **`index.html`:** set `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />`.
- **Dynamic titles & landmarks:** update `document.title` (`Editor | Voice Teleprompter` vs `Prompter | Voice Teleprompter`), ensure single `<main>`, clean heading hierarchy (`<h1>` in Editor, visually-hidden `<h1>` in Prompter), explicit `<label htmlFor>` associations for sliders and editor textarea.
- **Responsive layout (`responsive-design` & `form-factor-adaptation`):**
  - Replace `100vh` with `100dvh` (`min-height: 100dvh` / `height: 100dvh`).
  - Use CSS `@container` queries (`container: editor / inline-size`, `container: hud / inline-size`) to adapt Editor header/actions and Prompter HUD controls gracefully from desktop down to `320px` without horizontal overflow.
  - Apply `env(safe-area-inset-*)` padding on fixed HUD and Debug Drawer, and `scroll-padding-top` on `.prompter-scroll` so focused elements are never obscured by the HUD (WCAG 2.4.11).
  - Enforce target sizes (`--target-size: 24px`, `44px` under `@media (pointer: coarse)`).
  - Apply `text-wrap: balance` on headings and `text-wrap: pretty` on subtitles/paragraphs.
- **Keyboard & focus polish (`accessibility`):**
  - Add high-contrast `:focus-visible` outlines (`outline: 2px solid var(--accent-primary); outline-offset: 2px;`) and remove bare `outline: none` without replacement.
  - Respect `@media (prefers-reduced-motion: reduce)` by disabling smooth transitions and switching scroll interpolation to immediate positioning.
  - Keep `PrompterView` words clickable without adding hundreds of Tab stops (use native pointer click + `↑`/`↓` keyboard re-anchoring, with clear accessible instructions).

### Slice 4 — Visual Keyboard Shortcuts Modal (`<dialog>`)
- Create `src/data/shortcuts.ts` (single source of truth for all shortcuts: key code, display label, ES-ISO row/position, context `'editor' | 'prompter' | 'global'`, Spanish description).
- Create `src/components/KeyboardShortcutsModal.tsx`:
  - Uses native `<dialog closedby="any" aria-labelledby="...">` opened via `ref.current.showModal()` (no `role="dialog"`, no `aria-modal`, no manual focus trap).
  - Includes Safari fallback for `closedby="any"` (`pointerdown` + `pointerup` outside bounding rect when `!('closedBy' in HTMLDialogElement.prototype)`).
  - Applies `dialog:modal { overscroll-behavior: contain; }` and `dialog::backdrop { overflow: hidden; overscroll-behavior: contain; }`, with `dialog[open]` scoped layout styles.
  - Renders a visual **ES-ISO compact keyboard diagram** (number/symbol row with `+`/`-`, QWERTY row with `R`, ASDF row with `S`, `D`, `Ñ`, `Enter`, ZXCV row with `M`, bottom row with `⌘/Ctrl`, `Espacio`, arrow cluster `↑`/`↓`, plus `Esc` and `?`).
  - Bound keys are interactive `<button type="button">` elements (visually highlighted with context color/badge); hovering, focusing, or clicking a bound key highlights its action in a live detail panel; also renders a compact `<dl>` legend below for quick scanning and screen readers.
  - On narrow containers (`@container`), the keyboard diagram sits in a keyboard-scrollable region (`tabindex="0" role="region" aria-label="Diagrama de teclado"`) or switches cleanly so nothing overflows the viewport.
- Wire the modal in `App.tsx` (or shared trigger in `EditorView` + `PrompterHud`), replacing the old `hud-shortcuts-popover`.
- Guard `PrompterView`'s global `keydown` listener so that when the shortcuts modal is open (or any `<dialog open>` modal is active), `Esc` and other prompter shortcuts do not fire behind the dialog. Pressing `?` (outside editable fields) toggles/opens the modal in both views.

### Slice 5 — Installable PWA & Offline App Shell
- Install `vite-plugin-pwa` (devDependency).
- Create app icons in `public/icons/` (`icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`) matching the dark prompter aesthetic (`#0a0a0a` background, `#38bdf8` accent).
- Configure `VitePWA` in `vite.config.ts` (disabled when `mode === 'test'` or `process.env.VITEST` is set):
  - `registerType: 'autoUpdate'`
  - Web App Manifest: `name: 'Voice Teleprompter'`, `short_name: 'Teleprompter'`, `lang: 'es'`, `display: 'standalone'`, `theme_color: '#0a0a0a'`, `background_color: '#0a0a0a'`, `start_url: '/'`, `scope: '/'`, icons (192, 512, maskable).
  - Workbox `globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}']` with `navigateFallback: 'index.html'`.
- Update `index.html` with `<meta name="theme-color" content="#0a0a0a" />`, `<link rel="icon" ...>`, `<link rel="apple-touch-icon" ...>`.
- Add subtle offline indicator (via `navigator.onLine` + `online`/`offline` events) in `EditorView` footer and `PrompterView` notice so users know when offline that editing & manual/auto-scroll work offline while Web Speech requires network.

## 5. Deferred Commitments (v3 Backlog)
- **Drag-and-drop document upload into editor textarea:** tracked as a separate GitHub issue (`enhancement`) for v3, supporting `.txt` / `.md` (and potentially `.docx` / `.pdf` later) with clear dropzone feedback and confirmation before overwriting non-empty scripts.
