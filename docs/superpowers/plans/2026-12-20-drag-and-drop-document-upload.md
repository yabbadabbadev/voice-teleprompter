# Drag-and-Drop Document Upload into Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users drag and drop (or pick via button) local `.txt` and `.md` script documents into the editor `<textarea>` with literal text loading, non-flickering file-drag highlight, inline overwrite confirmation, and accessible error alerts.

**Architecture:** Extract pure file validation, line-ending normalization, and script merging into `src/core/scriptDocument.ts` (zero DOM/React dependencies, `Set` allowlists). Wire drag-and-drop handlers, a discreet **Cargar archivo** picker button, an inline `Reemplazar / Añadir al final / Cancelar` confirmation region, and a `role="alert"` error banner into `src/components/EditorView.tsx`, styled with existing tokens and container queries in `src/styles/app.css`.

**Tech Stack:** Vite 8, React 19, TypeScript 7.1, plain CSS custom properties, Vitest 5 Browser Mode (Playwright Chromium), `@yabbadabbadev/pepito` 0.4.

**Spec:** `docs/superpowers/specs/2026-12-20-drag-and-drop-document-upload-design.md`

## Global Constraints

- `src/core/` must remain pure TypeScript with zero DOM, `window`, or React dependencies.
- Use `Set` / `Map` instead of plain objects for allowlists (`AGENTS.md` rule).
- Zero new runtime dependencies — use native `file.text()`.
- Reuse existing CSS tokens (`--accent-primary`, `--accent-active-bg`, `--status-error`, `--target-size`, `--focus-ring-*`) and container query (`@container editor (inline-size <= 30rem)`).
- Never use `window.confirm` / `window.alert`.
- All UI copy is Spanish-first; keep Markdown syntax literal (no stripping).
- Sync `node_modules` with the pulled `package-lock.json` via `npm ci` before running tests.

## Review Focus

1. Trailing-dot/dotfile names (`guion.`, `.env`) and spoofed MIME types on disallowed extensions (`notes.pdf` with `type: 'text/plain'`) must be rejected. (Pinned in Task 1)
2. `validateScriptFileSelection([])` must return `{ ok: false }` so callers can safely read `files[0]` when `ok: true`; UI silently ignores an empty `FileList` (e.g., cancelled picker). (Pinned in Task 1 & Task 2)
3. Dragging selected text inside the `<textarea>` (non-file `DataTransfer` without `'Files'`) must never activate the dropzone highlight or call `preventDefault()`. (Pinned in Task 2)
4. Clicking **Cancelar** or pressing `Escape` inside the overwrite confirmation bar must leave `localStorage` and `<textarea>` untouched and restore focus to `<textarea>`. (Pinned in Task 2)
5. A rejected `file.text()` promise must display a `role="alert"` error without mutating the current script, and a slow earlier read must not overwrite a newer import. (Pinned in Task 2)

## File Structure

- Create: `src/core/scriptDocument.ts` — Pure constants, validation, line-ending normalization, and `replace`/`append` merge helpers.
- Create: `tests/scriptDocument.test.ts` — Unit tests for `src/core/scriptDocument.ts`.
- Modify: `src/components/EditorView.tsx` — Add file picker button, `.editor-dropzone` drag-and-drop handlers + overlay, inline confirmation bar, and dismissible error alert.
- Modify: `src/styles/app.css` — Add styles for `.editor-label-row`, `.editor-upload-button`, `.editor-import-alert`, `.editor-import-confirm`, `.editor-dropzone`, and `.editor-drop-overlay`, plus narrow-container wrapping.
- Create: `tests/editorDocumentUpload.test.tsx` — Outside-in Vitest Browser Mode tests using `@yabbadabbadev/pepito`.

---

### Task 1: Pure script document helpers (`src/core/scriptDocument.ts`)

**Files:**
- Create: `src/core/scriptDocument.ts`
- Test: `tests/scriptDocument.test.ts`

**Interfaces:**
- Consumes: none (pure module, zero imports).
- Produces:
  - `MAX_SCRIPT_FILE_BYTES: number` (`1024 * 1024`)
  - `ALLOWED_SCRIPT_EXTENSIONS: ReadonlySet<string>` (`new Set(['.txt', '.md'])`)
  - `ALLOWED_SCRIPT_MIME_TYPES: ReadonlySet<string>` (`new Set(['text/plain', 'text/markdown'])`)
  - `export interface ScriptFileDescriptor { name: string; type: string; size: number }`
  - `export type ScriptFileValidationResult = { ok: true } | { ok: false; message: string }`
  - `export type ScriptImportMode = 'replace' | 'append'`
  - `export function validateScriptFileSelection(files: ReadonlyArray<ScriptFileDescriptor>): ScriptFileValidationResult`
  - `export function normalizeLineEndings(text: string): string`
  - `export function mergeScriptContent(existing: string, incoming: string, mode: ScriptImportMode): string`

- [ ] **Step 1: Sync dependencies with the pulled lockfile**

Run: `npm ci`
Expected: exits `0` with `package-lock.json` dependencies installed (`typescript 7.1.2`, `@yabbadabbadev/pepito 0.4.0`).

- [ ] **Step 2: Write the failing unit tests in `tests/scriptDocument.test.ts`**

```ts
import { describe, it, expect } from 'vitest'
import {
  MAX_SCRIPT_FILE_BYTES,
  validateScriptFileSelection,
  normalizeLineEndings,
  mergeScriptContent,
} from '../src/core/scriptDocument'

describe('scriptDocument', () => {
  it('accepts a single .txt or .md file, including uppercase extensions and empty MIME', () => {
    expect(
      validateScriptFileSelection([
        { name: 'guion.txt', type: 'text/plain', size: 120 },
      ]),
    ).toEqual({ ok: true })
    expect(
      validateScriptFileSelection([
        { name: 'GUION.MD', type: '', size: 120 },
      ]),
    ).toEqual({ ok: true })
    expect(
      validateScriptFileSelection([
        { name: 'notas.TXT', type: 'text/plain;charset=utf-8', size: 120 },
      ]),
    ).toEqual({ ok: true })
  })

  it('accepts extensionless files when MIME type is text/plain or text/markdown (with optional charset)', () => {
    expect(
      validateScriptFileSelection([
        { name: 'guion', type: 'text/plain; charset=utf-8', size: 50 },
      ]),
    ).toEqual({ ok: true })
    expect(
      validateScriptFileSelection([
        { name: 'guion', type: 'text/markdown', size: 50 },
      ]),
    ).toEqual({ ok: true })
  })

  it('rejects empty selection and multiple files', () => {
    expect(validateScriptFileSelection([])).toEqual({
      ok: false,
      message: 'No se seleccionó ningún archivo.',
    })
    expect(
      validateScriptFileSelection([
        { name: 'uno.txt', type: 'text/plain', size: 10 },
        { name: 'dos.txt', type: 'text/plain', size: 10 },
      ]),
    ).toEqual({
      ok: false,
      message: 'Solo puedes cargar un archivo a la vez.',
    })
  })

  it('rejects unsupported extensions (even with spoofed text/plain MIME), trailing-dot names, and unknown dotfiles', () => {
    for (const file of [
      { name: 'doc.pdf', type: 'application/pdf', size: 100 },
      { name: 'doc.pdf', type: 'text/plain', size: 100 },
      { name: 'guion.', type: 'text/plain', size: 100 },
      { name: '.env', type: '', size: 100 },
      { name: 'data.json', type: 'application/json', size: 100 },
    ]) {
      expect(validateScriptFileSelection([file])).toEqual({
        ok: false,
        message: 'Formato no soportado. Usa archivos .txt o .md.',
      })
    }
  })

  it('rejects files strictly larger than MAX_SCRIPT_FILE_BYTES (1 MB) and allows exact boundary', () => {
    expect(
      validateScriptFileSelection([
        { name: 'limite.txt', type: 'text/plain', size: MAX_SCRIPT_FILE_BYTES },
      ]),
    ).toEqual({ ok: true })
    expect(
      validateScriptFileSelection([
        {
          name: 'grande.txt',
          type: 'text/plain',
          size: MAX_SCRIPT_FILE_BYTES + 1,
        },
      ]),
    ).toEqual({
      ok: false,
      message: 'El archivo supera el tamaño máximo permitido (1 MB).',
    })
  })

  it('normalizes CRLF and CR line endings to LF', () => {
    expect(normalizeLineEndings('uno\r\ndos\rtres\ncuatro')).toBe(
      'uno\ndos\ntres\ncuatro',
    )
  })

  it('merges script content for replace and append modes', () => {
    expect(mergeScriptContent('viejo', 'nuevo\r\nbloque', 'replace')).toBe(
      'nuevo\nbloque',
    )
    expect(mergeScriptContent('   \n  ', 'nuevo', 'append')).toBe('nuevo')
    expect(
      mergeScriptContent('Primer bloque   \n\n', '\n\nSegundo bloque\r\nfin', 'append'),
    ).toBe('Primer bloque\n\nSegundo bloque\nfin')
  })
})
```

- [ ] **Step 3: Run the unit test to verify it fails**

Run: `npm test -- --run tests/scriptDocument.test.ts`
Expected: FAIL — cannot resolve `../src/core/scriptDocument`.

- [ ] **Step 4: Implement `src/core/scriptDocument.ts`**

Export the exact constants, types, and functions from **Interfaces** above:
- `extractExtension(name: string): string | null`: find `lastIndexOf('.')`; return `lastDot > 0 ? name.slice(lastDot).toLowerCase() : null` (so dotfiles like `.env` return `null` and trailing-dot names like `guion.` return `'.'`, which fails the `ALLOWED_SCRIPT_EXTENSIONS` check).
- `normalizeMimeType(mime: string): string`: `mime.split(';', 1)[0].trim().toLowerCase()`.
- `validateScriptFileSelection`: check `length === 0`, `length > 1`, extension/MIME allowlists (strictly using `Set.has`), and `size > MAX_SCRIPT_FILE_BYTES`.
- `normalizeLineEndings`: `text.replace(/\r\n?/g, '\n')`.
- `mergeScriptContent`: for `'replace'`, return `normalizeLineEndings(incoming)`; for `'append'`, return `normalizeLineEndings(incoming)` if `existing.trim().length === 0`, otherwise `` `${normalizeLineEndings(existing).replace(/\s+$/, '')}\n\n${normalizeLineEndings(incoming).replace(/^\s+/, '')}` ``.

- [ ] **Step 5: Run the unit test to verify it passes**

Run: `npm test -- --run tests/scriptDocument.test.ts`
Expected: PASS (7 tests passing).

- [ ] **Step 6: Commit**

```bash
git add src/core/scriptDocument.ts tests/scriptDocument.test.ts
git commit -m "feat(core): add pure script document validation and merge helpers"
```

---

### Task 2: Editor drag-and-drop, file picker, confirmation bar & alerts

**Files:**
- Modify: `src/components/EditorView.tsx`
- Modify: `src/styles/app.css`
- Create: `tests/editorDocumentUpload.test.tsx`

**Interfaces:**
- Consumes from Task 1:
  - `validateScriptFileSelection(files: ReadonlyArray<ScriptFileDescriptor>): ScriptFileValidationResult`
  - `normalizeLineEndings(text: string): string`
  - `mergeScriptContent(existing: string, incoming: string, mode: ScriptImportMode): string`
  - `type ScriptImportMode`
- Preserves existing `EditorViewProps` unchanged (`script`, `onChange`, `onStart`, `onOpenShortcuts`).

- [ ] **Step 1: Write the failing outside-in browser tests in `tests/editorDocumentUpload.test.tsx`**

Import `'../src/styles/tokens.css'` and `'../src/styles/app.css'` at the top, clear `localStorage` in `beforeEach`, and use `@yabbadabbadev/pepito/react` (`mount`) plus `userEvent` from `vitest/browser`. Helper `dispatchFileDragEvent(target, type, files)` builds a `DragEvent(type, { bubbles: true, cancelable: true, dataTransfer })` using `new DataTransfer()` (attaching `File` objects via `dataTransfer.items.add(file)`).

Cover these exact test cases:
1. `'loads a dropped .md file literally into an empty editor, updates counts, and persists in localStorage'`
   - Drop `guion.md` (`# Título\n\n**Primera** frase\r\nSegunda línea`, `type: ''`) onto the textarea.
   - Expect textarea value `'# Título\n\n**Primera** frase\nSegunda línea'` (CRLF normalized, Markdown kept verbatim), `'2 bloques'` visible, and `localStorage` contains the exact string after unmount/remount.
2. `'loads a file via the Cargar archivo button and allows re-selecting the same file after clearing'`
   - Use `input[type="file"]` (triggered/associated with button `'Cargar archivo'`) via `userEvent.upload` with `guion.txt`, verify value loaded, clear textarea, upload the exact same `File` instance again, verify value loaded again.
3. `'shows dropzone highlight on file dragenter/dragover without nested flicker and clears on dragleave/drop'`
   - Dispatch `dragenter` on dropzone, nested `dragenter` on textarea, `dragleave` on textarea → overlay `'Suelta tu archivo .txt o .md aquí'` stays visible.
   - Dispatch final `dragleave` on dropzone → overlay disappears.
   - Dispatch `dragenter` then `drop` with `guion.txt` → overlay disappears and content loads.
4. `'ignores non-file text drags without showing the overlay or calling preventDefault'`
   - Build a `DataTransfer` with `setData('text/plain', 'hola')` (no `'Files'` type).
   - Dispatch `dragenter` and `dragover` (cancelable) → assert `event.defaultPrevented === false` and overlay is not in document.
5. `'asks for confirmation when editor is non-empty and supports Reemplazar, Añadir al final, Cancelar, and Escape'`
   - Fill editor with `'Guion actual'`.
   - Drop `extra.txt` (`'Nuevo bloque'`).
   - Verify region `Confirmar importación de guion` mentions `'extra.txt'` and textarea still has `'Guion actual'` (and `localStorage` still has `'Guion actual'`).
   - Click `'Cancelar'` → region disappears, textarea & `localStorage` unchanged, textarea has focus (`toHaveFocus()`).
   - Drop `extra.txt` again, press `Escape` inside the confirmation region → region disappears, textarea unchanged and focused.
   - Drop `extra.txt` again, click `'Añadir al final'` → textarea value is `'Guion actual\n\nNuevo bloque'`.
   - Drop `reemplazo.txt` (`'Solo esto'`), click `'Reemplazar'` → textarea value is `'Solo esto'`.
6. `'shows dismissible role="alert" errors for invalid type, oversized file, multiple files, empty file, and read failure without modifying script'`
   - Pre-fill editor with `'Guion seguro'`.
   - Test dropping:
     - `malo.pdf` (`type: 'application/pdf'`) → `'Formato no soportado. Usa archivos .txt o .md.'`
     - `enorme.txt` (`size` > `1024 * 1024`) → `'El archivo supera el tamaño máximo permitido (1 MB).'`
     - `[uno.txt, dos.txt]` → `'Solo puedes cargar un archivo a la vez.'`
     - `vacio.txt` (`'   \n  '`) → `'El archivo está vacío.'`
     - `roto.txt` where `Object.defineProperty(file, 'text', { value: () => Promise.reject(new Error('boom')) })` → `'No se pudo leer el archivo.'`
   - For each error: assert `role="alert"` is visible with exact Spanish message, textarea still has `'Guion seguro'`, and clicking `'Cerrar aviso'` hides the alert.
7. `'silently ignores an empty FileList and ignores stale slow reads superseded by a newer file'`
   - Pre-fill editor with `'Base'`.
   - Dispatch `change` / `drop` with empty `DataTransfer` (0 files) → no alert shown, script stays `'Base'`.
   - Create `lento.txt` with a deferred `text()` promise and `rapido.txt` resolving immediately; drop `lento.txt`, then drop `rapido.txt`, then resolve `lento.txt` → confirmation region references `'rapido.txt'` (not `'lento.txt'`), and clicking `'Reemplazar'` loads `'rapido.txt'` content.

- [ ] **Step 2: Run the browser test to verify it fails**

Run: `npm test -- --run tests/editorDocumentUpload.test.tsx`
Expected: FAIL — `'Cargar archivo'` button and dropzone overlay/confirmation do not exist yet.

- [ ] **Step 3: Implement document upload UI & handlers in `src/components/EditorView.tsx`**

Keep the change contained in `EditorView.tsx`:
- Add refs: `textareaRef`, `fileInputRef`, `dragDepthRef`, `importRequestIdRef`.
- Add state:
  - `isDraggingFile: boolean`
  - `importError: string | null`
  - `pendingImport: { fileName: string; content: string } | null`
- Add helper `isFileDrag(dataTransfer: DataTransfer | null): boolean` returning `dataTransfer !== null && Array.from(dataTransfer.types).includes('Files')`.
- Add `processFiles(fileList: FileList | null)`:
  - If `!fileList || fileList.length === 0`, return immediately (no error).
  - Convert with `Array.from(fileList)` and call `validateScriptFileSelection(files)`.
  - If `!validation.ok`: set `importError(validation.message)` and return (do not touch `script` or `pendingImport`).
  - Increment `importRequestIdRef.current`, capture `requestId`, clear `importError`, and `await file.text()` inside `try/catch`.
  - If `requestId !== importRequestIdRef.current`, return (stale read).
  - On catch: set `importError('No se pudo leer el archivo.')` and return.
  - Normalize with `normalizeLineEndings(rawText)`. If `normalized.trim().length === 0`, set `importError('El archivo está vacío.')` and return.
  - If `script.trim().length === 0`, call `onChange(normalized)` and clear `pendingImport`.
  - Otherwise set `pendingImport({ fileName: file.name, content: normalized })`.
- Add `applyPendingImport(mode: ScriptImportMode)`:
  - If `!pendingImport`, return; call `onChange(mergeScriptContent(script, pendingImport.content, mode))`, clear `pendingImport`, and focus `textareaRef.current`.
- Add `cancelPendingImport()`: clear `pendingImport` and focus `textareaRef.current`.
- Handle `Escape` inside the confirmation region (`onKeyDown`: `event.key === 'Escape'` → `event.preventDefault()`, `event.stopPropagation()`, `cancelPendingImport()`).
- Wire dropzone drag events (`onDragEnter`, `onDragOver`, `onDragLeave`, `onDrop`) on `.editor-dropzone`, strictly gated by `isFileDrag(event.dataTransfer)`:
  - `dragenter`: `preventDefault()`, `dragDepthRef.current += 1`, `setIsDraggingFile(true)`.
  - `dragover`: `preventDefault()`, `event.dataTransfer.dropEffect = 'copy'`, `setIsDraggingFile(true)`.
  - `dragleave`: `dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)`, if `0` set `setIsDraggingFile(false)`.
  - `drop`: `preventDefault()`, `dragDepthRef.current = 0`, `setIsDraggingFile(false)`, `void processFiles(event.dataTransfer.files)`.
- Render inside `.editor-body`:
  - `.editor-label-row` with `<label htmlFor="script-editor" className="editor-label">Guion</label>`, button `<button type="button" className="editor-upload-button" onClick={() => fileInputRef.current?.click()}>Cargar archivo</button>`, and visually hidden `<input ref={fileInputRef} type="file" className="visually-hidden" accept=".txt,.md,text/plain,text/markdown" tabIndex={-1} aria-hidden="true" onChange={(e) => { void processFiles(e.currentTarget.files); e.currentTarget.value = ''; }} />`.
  - When `importError` is set: `<div className="editor-import-alert" role="alert">` displaying the message and a button `Cerrar aviso`.
  - When `pendingImport` is set: `<div className="editor-import-confirm" role="region" aria-label="Confirmar importación de guion" onKeyDown={...}>` reading ``Ya hay un guion en el editor. ¿Qué quieres hacer con «${pendingImport.fileName}»?`` with buttons **Reemplazar**, **Añadir al final**, and **Cancelar**.
  - `.editor-dropzone` (with modifier `.editor-dropzone--active` when `isDraggingFile`) wrapping `<textarea ref={textareaRef} ... />` and, when `isDraggingFile`, `<div className="editor-drop-overlay" aria-hidden="true">Suelta tu archivo .txt o .md aquí</div>`.

- [ ] **Step 4: Add editor document upload styles in `src/styles/app.css`**

Add rules for:
- `.editor-label-row`: `display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;`
- `.editor-upload-button`: secondary surface button matching `.editor-shortcuts-button` aesthetic (`--bg-surface`, `--border-subtle`, `--radius-sm`, `--target-size` inherited from global button rule).
- `.editor-import-alert` & `.editor-import-dismiss`: inline alert styled with `--status-error` border and subtle error tint.
- `.editor-import-confirm`, `.editor-import-actions`, and action buttons (`Reemplazar` using `--accent-primary`, `Añadir al final` secondary surface, `Cancelar` subtle border/transparent).
- `.editor-dropzone` (`position: relative; display: flex; flex-direction: column;`), `.editor-dropzone--active .editor-textarea` (`border-color: var(--accent-primary);`), and `.editor-drop-overlay` (`position: absolute; inset: 0; pointer-events: none; display: grid; place-items: center; border-radius: var(--radius-md); border: 2px dashed var(--accent-primary); background-color: var(--accent-active-bg); color: var(--text-primary); font-weight: 600;`).
- Wrap `.editor-import-alert`, `.editor-import-confirm`, and `.editor-import-actions` cleanly inside `@container editor (inline-size <= 30rem)`.
- Guard any transition under `@media (prefers-reduced-motion: no-preference)`.

- [ ] **Step 5: Run the new browser test and full verification suite**

Run: `npm test -- --run tests/editorDocumentUpload.test.tsx && npm test -- --run && npm run lint && npm run build`
Expected: all unit and browser tests PASS, `oxlint` reports zero errors/warnings, `tsc -b && vite build` exits `0`.

- [ ] **Step 6: Commit**

```bash
git add src/components/EditorView.tsx src/styles/app.css tests/editorDocumentUpload.test.tsx
git commit -m "feat(editor): support drag-and-drop and picker upload for .txt/.md scripts"
```

---

## Self-Review

- **Spec coverage:** Pure helper (`src/core/scriptDocument.ts`), `.txt`/`.md` validation with `Set` allowlists and 1 MB limit, CRLF normalization, literal Markdown loading, **Cargar archivo** button with input reset, non-flickering file-drag overlay ignoring text drags, inline **Reemplazar / Añadir al final / Cancelar** bar with `Escape` and focus return, `role="alert"` dismissible errors including empty/unreadable files, no extra success toast, and unit + `@yabbadabbadev/pepito` browser tests are all mapped across Tasks 1 and 2.
- **Type consistency:** `ScriptFileDescriptor`, `ScriptFileValidationResult`, `ScriptImportMode`, `validateScriptFileSelection`, `normalizeLineEndings`, and `mergeScriptContent` match identically between Task 1 (`Produces`) and Task 2 (`Consumes`).
- **Review Focus:** All 5 edge cases are pinned by explicit tests (Task 1 tests 3–4; Task 2 tests 4, 5, 6, 7).
- **Proportion:** Concise 2-task plan; steps specify exact signatures, copy, and assertions without transcribing full component bodies.
