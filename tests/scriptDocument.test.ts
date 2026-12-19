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
      { name: '.env', type: 'text/plain', size: 100 },
      { name: '.gitignore', type: 'text/markdown', size: 100 },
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
