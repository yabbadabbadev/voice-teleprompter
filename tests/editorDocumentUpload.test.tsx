import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { mount } from '@yabbadabbadev/pepito/react'
import '../src/styles/tokens.css'
import '../src/styles/app.css'
import { App } from '../src/App'
import { MAX_SCRIPT_FILE_BYTES } from '../src/core/scriptDocument'
import { createFakeSpeechProvider } from './helpers/fakeSpeechProvider'

function createFileDataTransfer(files: ReadonlyArray<File>): DataTransfer {
  const dataTransfer = new DataTransfer()
  for (const file of files) {
    dataTransfer.items.add(file)
  }
  return dataTransfer
}

function dispatchFileDragEvent(
  target: Element,
  type: 'dragenter' | 'dragover' | 'dragleave' | 'drop',
  files: ReadonlyArray<File>,
): DragEvent {
  const event = new DragEvent(type, {
    bubbles: true,
    cancelable: true,
    dataTransfer: createFileDataTransfer(files),
  })
  target.dispatchEvent(event)
  return event
}

function dispatchCustomDataTransferDragEvent(
  target: Element,
  type: 'dragenter' | 'dragover' | 'dragleave' | 'drop',
  dataTransfer: Pick<DataTransfer, 'types' | 'files' | 'dropEffect'>,
): DragEvent {
  const event = new DragEvent(type, {
    bubbles: true,
    cancelable: true,
  })
  Object.defineProperty(event, 'dataTransfer', {
    value: dataTransfer,
    configurable: true,
  })
  target.dispatchEvent(event)
  return event
}

function createTextDragEvent(
  type: 'dragenter' | 'dragover',
  text: string,
): DragEvent {
  const dataTransfer = new DataTransfer()
  dataTransfer.setData('text/plain', text)
  return new DragEvent(type, {
    bubbles: true,
    cancelable: true,
    dataTransfer,
  })
}

describe('Editor document upload (outside-in)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(async () => {
    await page.viewport(1280, 720)
  })

  it('loads a dropped .md file literally into an empty editor, updates counts, and persists in localStorage', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, '')
    const rawMarkdown = '# Título\n\n**Primera** frase\r\nSegunda línea'
    const expectedText = '# Título\n\n**Primera** frase\nSegunda línea'
    const file = new File([rawMarkdown], 'guion.md', { type: '' })

    dispatchFileDragEvent(textarea.element(), 'drop', [file])

    await expect.element(textarea).toHaveValue(expectedText)
    await expect.element(screen.getByText(/2 bloques/i)).toBeVisible()

    await screen.unmount()
    const remounted = await mount(<App speechProvider={fake.provider} />)
    await expect.element(remounted.getByLabelText('Guion')).toHaveValue(expectedText)
  })

  it('loads a file via the Cargar archivo button and allows re-selecting the same file after clearing', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const uploadButton = screen.getByRole('button', { name: 'Cargar archivo' })
    await expect.element(uploadButton).toBeVisible()

    const fileInput = document.querySelector('input[type="file"]')
    expect(fileInput).not.toBeNull()

    const file = new File(['Guion desde selector'], 'guion.txt', {
      type: 'text/plain',
    })
    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, '')

    await userEvent.upload(fileInput as HTMLElement, file)
    await expect.element(textarea).toHaveValue('Guion desde selector')

    await userEvent.fill(textarea, '')
    await expect.element(textarea).toHaveValue('')

    await userEvent.upload(fileInput as HTMLElement, file)
    await expect.element(textarea).toHaveValue('Guion desde selector')
  })

  it('shows dropzone highlight on file dragenter/dragover without nested flicker and clears on dragleave/drop', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, '')
    const dropzone = textarea.element().closest('.editor-dropzone')
    expect(dropzone).not.toBeNull()

    const file = new File(['Texto soltado'], 'guion.txt', {
      type: 'text/plain',
    })

    dispatchFileDragEvent(dropzone as Element, 'dragenter', [file])
    const overlay = screen.getByText('Suelta tu archivo .txt o .md aquí')
    await expect.element(overlay).toBeVisible()
    const overlayStyle = getComputedStyle(overlay.element())
    expect(overlayStyle.backdropFilter).toContain('blur(')

    // Nested enter/leave inside textarea must keep the overlay visible
    dispatchFileDragEvent(textarea.element(), 'dragenter', [file])
    dispatchFileDragEvent(textarea.element(), 'dragleave', [file])
    await expect.element(overlay).toBeVisible()

    // Leaving the outer dropzone clears the overlay
    dispatchFileDragEvent(dropzone as Element, 'dragleave', [file])
    await expect.element(overlay).not.toBeInTheDocument()

    // Dropping a file clears the overlay and loads the script
    dispatchFileDragEvent(dropzone as Element, 'dragenter', [file])
    await expect.element(overlay).toBeVisible()
    dispatchFileDragEvent(dropzone as Element, 'drop', [file])
    await expect.element(overlay).not.toBeInTheDocument()
    await expect.element(textarea).toHaveValue('Texto soltado')
  })

  it('ignores non-file text drags without showing the overlay or calling preventDefault', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, '')
    const dropzone = textarea.element().closest('.editor-dropzone')
    expect(dropzone).not.toBeNull()

    const enterEvent = createTextDragEvent('dragenter', 'hola')
    const overEvent = createTextDragEvent('dragover', 'hola')

    dropzone?.dispatchEvent(enterEvent)
    dropzone?.dispatchEvent(overEvent)

    expect(enterEvent.defaultPrevented).toBe(false)
    expect(overEvent.defaultPrevented).toBe(false)
    await expect
      .element(screen.getByText('Suelta tu archivo .txt o .md aquí'))
      .not.toBeInTheDocument()
  })

  it('asks for confirmation when editor is non-empty and supports Reemplazar, Añadir al final, Cancelar, and Escape', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Guion actual')

    const extraFile = new File(['Nuevo bloque'], 'extra.txt', {
      type: 'text/plain',
    })
    dispatchFileDragEvent(textarea.element(), 'drop', [extraFile])

    const confirmRegion = screen.getByRole('region', {
      name: 'Confirmar importación de guion',
    })
    await expect.element(confirmRegion).toBeVisible()
    await expect.element(confirmRegion).toMatchTextContent(/extra\.txt/)
    await expect.element(textarea).toHaveValue('Guion actual')
    expect(localStorage.getItem('voice-teleprompter:script')).toBe('Guion actual')

    // Cancelar restores focus and leaves script + localStorage untouched
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await expect.element(confirmRegion).not.toBeInTheDocument()
    await expect.element(textarea).toHaveValue('Guion actual')
    await expect.element(textarea).toHaveFocus()
    expect(localStorage.getItem('voice-teleprompter:script')).toBe('Guion actual')

    // Escape immediately after dropping cancels without requiring an extra click first
    dispatchFileDragEvent(textarea.element(), 'drop', [extraFile])
    await expect.element(confirmRegion).toBeVisible()
    await expect.element(confirmRegion).toHaveFocus()
    await expect
      .element(
        confirmRegion.element().querySelector('[aria-live="polite"]') as HTMLElement | null,
      )
      .toBeVisible()
    await userEvent.keyboard('{Escape}')
    await expect.element(confirmRegion).not.toBeInTheDocument()
    await expect.element(textarea).toHaveValue('Guion actual')
    await expect.element(textarea).toHaveFocus()

    // Añadir al final appends separated by a blank line
    dispatchFileDragEvent(textarea.element(), 'drop', [extraFile])
    await userEvent.click(
      screen.getByRole('button', { name: 'Añadir al final' }),
    )
    await expect.element(confirmRegion).not.toBeInTheDocument()
    await expect.element(textarea).toHaveValue('Guion actual\n\nNuevo bloque')

    // Reemplazar replaces the entire script
    const replaceFile = new File(['Solo esto'], 'reemplazo.txt', {
      type: 'text/plain',
    })
    dispatchFileDragEvent(textarea.element(), 'drop', [replaceFile])
    await userEvent.click(screen.getByRole('button', { name: 'Reemplazar' }))
    await expect.element(confirmRegion).not.toBeInTheDocument()
    await expect.element(textarea).toHaveValue('Solo esto')
  })

  it('shows dismissible role="alert" errors for invalid type, oversized file, multiple files, empty file, and read failure without modifying script', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Guion seguro')

    const brokenFile = new File(['irrelevant'], 'roto.txt', {
      type: 'text/plain',
    })
    Object.defineProperty(brokenFile, 'text', {
      value: () => Promise.reject(new Error('boom')),
    })

    const cases: Array<{
      trigger: () => void
      message: string
    }> = [
      {
        trigger: () =>
          dispatchFileDragEvent(textarea.element(), 'drop', [
            new File(['%PDF'], 'malo.pdf', { type: 'application/pdf' }),
          ]),
        message: 'Formato no soportado. Usa archivos .txt o .md.',
      },
      {
        trigger: () =>
          dispatchFileDragEvent(textarea.element(), 'drop', [
            new File(['a'.repeat(MAX_SCRIPT_FILE_BYTES + 1)], 'enorme.txt', {
              type: 'text/plain',
            }),
          ]),
        message: 'El archivo supera el tamaño máximo permitido (1 MB).',
      },
      {
        trigger: () =>
          dispatchFileDragEvent(textarea.element(), 'drop', [
            new File(['uno'], 'uno.txt', { type: 'text/plain' }),
            new File(['dos'], 'dos.txt', { type: 'text/plain' }),
          ]),
        message: 'Solo puedes cargar un archivo a la vez.',
      },
      {
        trigger: () =>
          dispatchFileDragEvent(textarea.element(), 'drop', [
            new File(['   \n  '], 'vacio.txt', { type: 'text/plain' }),
          ]),
        message: 'El archivo está vacío.',
      },
      {
        trigger: () =>
          dispatchCustomDataTransferDragEvent(textarea.element(), 'drop', {
            types: ['Files'],
            files: [brokenFile] as unknown as FileList,
            dropEffect: 'copy',
          }),
        message: 'No se pudo leer el archivo.',
      },
    ]

    for (const testCase of cases) {
      testCase.trigger()
      const alert = screen.getByRole('alert')
      await expect.element(alert).toBeVisible()
      await expect
        .element(alert)
        .toMatchTextContent(testCase.message)
      await expect.element(textarea).toHaveValue('Guion seguro')

      await userEvent.click(
        screen.getByRole('button', { name: 'Cerrar aviso' }),
      )
      await expect.element(alert).not.toBeInTheDocument()
    }
  })

  it('silently ignores an empty FileList and ignores stale slow reads superseded by a newer file', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Base')

    dispatchFileDragEvent(textarea.element(), 'drop', [])
    await expect.element(screen.getByRole('alert')).not.toBeInTheDocument()
    await expect.element(textarea).toHaveValue('Base')

    let resolveSlow!: (value: string) => void
    const slowFile = new File(['Contenido lento'], 'lento.txt', {
      type: 'text/plain',
    })
    Object.defineProperty(slowFile, 'text', {
      value: () =>
        new Promise<string>((resolve) => {
          resolveSlow = resolve
        }),
    })

    const fastFile = new File(['Contenido rapido'], 'rapido.txt', {
      type: 'text/plain',
    })

    dispatchCustomDataTransferDragEvent(textarea.element(), 'drop', {
      types: ['Files'],
      files: [slowFile] as unknown as FileList,
      dropEffect: 'copy',
    })
    dispatchCustomDataTransferDragEvent(textarea.element(), 'drop', {
      types: ['Files'],
      files: [fastFile] as unknown as FileList,
      dropEffect: 'copy',
    })

    const confirmRegion = screen.getByRole('region', {
      name: 'Confirmar importación de guion',
    })
    await expect.element(confirmRegion).toMatchTextContent(/rapido\.txt/)

    resolveSlow('Contenido lento')
    await Promise.resolve()
    await Promise.resolve()

    await expect.element(confirmRegion).toMatchTextContent(/rapido\.txt/)
    await userEvent.click(screen.getByRole('button', { name: 'Reemplazar' }))
    await expect.element(textarea).toHaveValue('Contenido rapido')
  })

  it('keeps confirmation text compact (no 240px flex-basis height blowup) on narrow viewports', async () => {
    await page.viewport(320, 568)
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Guion actual')
    dispatchFileDragEvent(textarea.element(), 'drop', [
      new File(['Nuevo'], 'extra.txt', { type: 'text/plain' }),
    ])

    const confirmRegion = screen.getByRole('region', {
      name: 'Confirmar importación de guion',
    })
    await expect.element(confirmRegion).toBeVisible()
    const promptText = confirmRegion.element().querySelector('.editor-import-confirm-text')
    expect(promptText).not.toBeNull()
    expect(promptText!.getBoundingClientRect().height).toBeLessThan(120)
  })
})
