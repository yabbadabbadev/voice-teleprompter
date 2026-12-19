# Drag-and-Drop Document Upload into Editor — Design

- **Issue:** [yabbadabbadev/voice-teleprompter#15](https://github.com/yabbadabbadev/voice-teleprompter/issues/15)
- **Status:** Approved
- **Size:** Small change (single vertical feature in `EditorView` + pure helper in `src/core/`)

## Intent & Why

Let users load existing local `.txt` and `.md` scripts directly into the editor without copy-pasting, while preserving the immediate `localStorage` persistence and keyboard/touch accessibility of the editor.

## Goals, Non-Goals & Anti-Goals

**Goals**
- Drag and drop a single `.txt` or `.md` file onto the editor `<textarea>` dropzone to load its text content literally.
- Provide a discreet **Cargar archivo** button for keyboard and touch accessibility (hidden `<input type="file">`).
- Show a clear visual dropzone highlight during file drags (`dragenter` / `dragover` / `dragleave`) without flickering on nested elements.
- Prevent accidental overwrites when the editor already contains non-whitespace text via an inline confirmation bar (**Reemplazar**, **Añadir al final**, **Cancelar**).
- Show clear, accessible inline error feedback (`role="alert"`) for unsupported file types, multiple files, oversized files, empty files, or read failures.
- Keep zero new runtime dependencies and cover behavior with unit tests plus outside-in Vitest Browser Mode tests using `@yabbadabbadev/pepito`.

**Non-Goals**
- Stripping or transforming Markdown syntax (`#`, `**`, links, YAML frontmatter).
- Global full-window drag-and-drop interception outside the editor dropzone.
- Binary formats (`.pdf`, `.docx`, `.rtf`), multi-file concatenation, or drag-and-drop inside `PrompterView`.

**Anti-Goals**
- Never interfere with dragging selected text inside the `<textarea>`.
- Never use blocking native dialogs (`window.confirm` / `window.alert`).
- Never silently overwrite an existing script in `localStorage` with an invalid, empty, or unconfirmed file.

## Constraints

- `src/core/` must remain pure TypeScript with zero DOM, `window`, or React dependencies.
- Reuse existing CSS design tokens (`--accent-primary`, `--accent-active-bg`, `--status-error`, `--target-size`, `--focus-ring-*`) and container query (`@container editor (inline-size <= 30rem)`).
- Use `Set` instead of plain objects for extension/MIME allowlists (`AGENTS.md` rule).
- All UI copy is Spanish-first.

## Approaches Considered

1. **Option A — Literal text load + inline confirmation (Chosen):** Read a single `.txt`/`.md` via native `file.text()`, insert verbatim into `<textarea>`, add a discreet **Cargar archivo** button, and guard non-empty editors with an inline **Reemplazar / Añadir al final / Cancelar** bar. Minimal change, zero dependencies, preserves `scriptParser.ts` contract, easy to extend later if Markdown cleanup is ever requested.
2. **Option B — Load with automatic Markdown stripping:** Add a pure Markdown-to-plain-text converter in `src/core/`. Helpful for heavy Obsidian/Notion notes, but adds complexity and risks silently removing characters the user wanted to keep.
3. **Option C — Full-view dropzone + preview modal:** Accept drops anywhere on the editor view and always open a preview modal before importing. Harder to miss the target, but adds an extra click even on an empty editor and extra UI chrome for a minimal app.

## Design Decisions

**1. Pure helper (`src/core/scriptDocument.ts`)**
- Export constants: `MAX_SCRIPT_FILE_BYTES = 1024 * 1024` (1 MB), `ALLOWED_SCRIPT_EXTENSIONS = new Set(['.txt', '.md'])`, `ALLOWED_SCRIPT_MIME_TYPES = new Set(['text/plain', 'text/markdown'])`.
- `validateScriptFileSelection(files: ReadonlyArray<{ name: string; type: string; size: number }>)` returns `{ ok: true }` or `{ ok: false; message: string }`:
  - `files.length === 0`: ignored in UI (not an error).
  - `files.length > 1`: error `"Solo puedes cargar un archivo a la vez."`
  - Extension/MIME check: extract lowercase extension after the last `.`. If an extension is present, it must be in `ALLOWED_SCRIPT_EXTENSIONS` (allows empty MIME, which browsers sometimes send for `.md`). If there is no extension, accept only if the MIME type (stripped of `;charset=...` and lowercased) is in `ALLOWED_SCRIPT_MIME_TYPES`. Otherwise error `"Formato no soportado. Usa archivos .txt o .md."`
  - Size check: `size > MAX_SCRIPT_FILE_BYTES` → error `"El archivo supera el tamaño máximo permitido (1 MB)."`
- `normalizeLineEndings(text: string): string` converts `\r\n` and `\r` to `\n`.
- `mergeScriptContent(existing: string, incoming: string, mode: 'replace' | 'append'): string`:
  - `'replace'`: returns `normalizeLineEndings(incoming)`.
  - `'append'`: if `existing.trim().length === 0`, returns `normalizeLineEndings(incoming)`; otherwise joins `${existing.replace(/\s+$/, '')}\n\n${normalizeLineEndings(incoming).replace(/^\s+/, '')}` so the imported script starts as a distinct hook block.

**2. UI & State (`src/components/EditorView.tsx`, `src/styles/app.css`)**
- Add `.editor-label-row` containing `<label htmlFor="script-editor">Guion</label>` and a secondary **Cargar archivo** button triggering a visually hidden `<input type="file" accept=".txt,.md,text/plain,text/markdown" />`. Reset `input.value = ''` after reading so picking the same file again re-triggers `onChange`.
- Wrap `<textarea>` inside `.editor-dropzone` with drag handlers gated by `Array.from(dataTransfer.types).includes('Files')`:
  - Maintain a `dragDepthRef` counter so nested `dragenter`/`dragleave` events never flicker.
  - Non-file drags (e.g. text selection) never call `preventDefault()` and never show the overlay.
  - When active, show a non-interactive overlay (`pointer-events: none`) reading `"Suelta tu archivo .txt o .md aquí"`.
- After `file.text()` resolves:
  - If it throws/rejects → show error `"No se pudo leer el archivo."`
  - If `normalized.trim().length === 0` → show error `"El archivo está vacío."` and leave current script unchanged.
  - If `script.trim().length === 0` → call `onChange(normalized)` immediately.
  - Otherwise → store `{ fileName, content: normalized }` in `pendingImport` and render an inline confirmation bar (`role="region"`, `aria-label="Confirmar importación de guion"`) above the dropzone with `"Ya hay un guion en el editor. ¿Qué quieres hacer con «${fileName}»?"` and buttons **Reemplazar**, **Añadir al final**, and **Cancelar** (`Escape` inside the bar cancels). Completing or cancelling restores focus to `<textarea>`.
- Render validation/read errors in an inline `role="alert"` banner above the dropzone with a dismiss button (`Cerrar aviso`), cleared automatically on the next successful file import attempt.
- No extra toast on successful import: the updated `<textarea>` and existing `aria-live="polite"` block/word counters confirm the import immediately.

## Left to Builder

- Exact spacing/border styling matching the existing dark editor aesthetic and container-query wrapping.
- Whether to show the file drag/upload logic directly inside `EditorView.tsx` or extract a small local helper function for processing a selected/dropped `FileList`.
- Running `npm ci` once implementation begins so local `node_modules` matches the pulled `package-lock.json` (`typescript 7.1.2`, `@yabbadabbadev/pepito 0.4.0`).

## Verification Plan

- **Unit tests (`tests/scriptDocument.test.ts`):** extension/MIME edge cases, uppercase extensions, empty MIME for `.md`, `;charset=utf-8`, extensionless `text/plain`, spoofed MIME with bad extension, multiple files, size limit, CRLF normalization, `replace` and `append` merging.
- **Outside-in browser tests (`tests/editorDocumentUpload.test.tsx`):** Vitest Browser Mode with `@yabbadabbadev/pepito` covering drag/drop `.txt` and `.md` (literal Markdown), file picker upload (including re-selecting the same file), drag highlight without flicker and ignored text-selection drags, overwrite confirmation (**Reemplazar**, **Añadir al final**, **Cancelar**, `Escape`), `localStorage` persistence, and error alerts (unsupported type, > 1 MB, multiple files, empty file, read error).
