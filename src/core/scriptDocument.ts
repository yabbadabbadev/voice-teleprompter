export const MAX_SCRIPT_FILE_BYTES = 1024 * 1024

export const ALLOWED_SCRIPT_EXTENSIONS: ReadonlySet<string> = new Set([
  '.txt',
  '.md',
])

export const ALLOWED_SCRIPT_MIME_TYPES: ReadonlySet<string> = new Set([
  'text/plain',
  'text/markdown',
])

export interface ScriptFileDescriptor {
  name: string
  type: string
  size: number
}

export type ScriptFileValidationResult =
  | { ok: true }
  | { ok: false; message: string }

export type ScriptImportMode = 'replace' | 'append'

function extractExtension(name: string): string | null {
  const lastDot = name.lastIndexOf('.')
  return lastDot > 0 ? name.slice(lastDot).toLowerCase() : null
}

function normalizeMimeType(mime: string): string {
  return mime.split(';', 1)[0].trim().toLowerCase()
}

/**
 * Validates that a selection contains exactly one supported plain-text or Markdown script file
 * within the maximum allowed size.
 */
export function validateScriptFileSelection(
  files: ReadonlyArray<ScriptFileDescriptor>,
): ScriptFileValidationResult {
  if (files.length === 0) {
    return { ok: false, message: 'No se seleccionó ningún archivo.' }
  }

  if (files.length > 1) {
    return { ok: false, message: 'Solo puedes cargar un archivo a la vez.' }
  }

  const file = files[0]
  const extension = extractExtension(file.name)
  const mime = normalizeMimeType(file.type)
  const isSupportedFormat =
    extension !== null
      ? ALLOWED_SCRIPT_EXTENSIONS.has(extension)
      : ALLOWED_SCRIPT_MIME_TYPES.has(mime)

  if (!isSupportedFormat) {
    return {
      ok: false,
      message: 'Formato no soportado. Usa archivos .txt o .md.',
    }
  }

  if (file.size > MAX_SCRIPT_FILE_BYTES) {
    return {
      ok: false,
      message: 'El archivo supera el tamaño máximo permitido (1 MB).',
    }
  }

  return { ok: true }
}

/**
 * Converts CRLF and CR line endings to LF so imported scripts match textarea values.
 */
export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n?/g, '\n')
}

/**
 * Merges incoming script text into the current script using replace or blank-line-delimited append.
 */
export function mergeScriptContent(
  existing: string,
  incoming: string,
  mode: ScriptImportMode,
): string {
  const normalizedIncoming = normalizeLineEndings(incoming)
  if (mode === 'replace' || existing.trim().length === 0) {
    return normalizedIncoming
  }

  const trimmedExisting = normalizeLineEndings(existing).replace(/\s+$/, '')
  const trimmedIncoming = normalizedIncoming.replace(/^\s+/, '')
  return `${trimmedExisting}\n\n${trimmedIncoming}`
}
