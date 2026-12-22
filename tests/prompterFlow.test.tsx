import { describe, it, expect, beforeEach } from 'vitest'
import { userEvent } from 'vitest/browser'
import { mount } from '@yabbadabbadev/pepito/react'
import { App } from '../src/App'
import { createFakeSpeechProvider } from './helpers/fakeSpeechProvider'

describe('Voice Teleprompter end-to-end flow (outside-in)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('prevents starting with empty script and enters prompter with valid text', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, '   ')
    await expect
      .element(screen.getByRole('button', { name: /iniciar prompter/i }))
      .toBeDisabled()

    await userEvent.fill(
      textarea,
      'Primera frase gancho aquí.\n\nSegunda frase gancho ahora.',
    )
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()
    expect(fake.getLang()).toBe('es-ES')
    expect(fake.getStartCount()).toBe(1)
  })

  it('tracks voice transcripts, restarts current block with R, toggles mirror with M, debug with D, and pauses/resumes with Space', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(
      textarea,
      'Primera frase gancho aquí.\n\nSegunda frase gancho ahora.',
    )
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()

    fake.emitTranscript({
      finalText: '',
      interimText: 'segunda frase gancho',
      timestamp: Date.now(),
    })
    await expect
      .element(screen.getByTestId('word-6'))
      .toHaveAttribute('data-state', 'read')
    await expect
      .element(screen.getByTestId('word-6'))
      .toHaveAttribute('data-recognized-recent', 'true')
    await expect
      .element(screen.getByTestId('word-7'))
      .toHaveAttribute('data-state', 'active')

    // Restart current block (block 1 starts at word index 4)
    await userEvent.keyboard('r')
    await expect
      .element(screen.getByTestId('word-4'))
      .toHaveAttribute('data-state', 'active')
    await expect
      .element(screen.getByTestId('word-6'))
      .not.toHaveAttribute('data-recognized-recent')

    // Mirror mode
    await userEvent.keyboard('m')
    await expect
      .element(screen.getByTestId('prompter-canvas'))
      .toHaveAttribute('data-mirror', 'true')

    // Debug drawer
    await userEvent.keyboard('d')
    await expect.element(screen.getByTestId('debug-drawer')).toBeVisible()

    // Pause / resume with Space
    expect(fake.getStartCount()).toBe(1)
    expect(fake.getStopCount()).toBe(0)
    await userEvent.keyboard(' ')
    expect(fake.getStopCount()).toBe(1)
    await expect
      .element(screen.getByRole('button', { name: /escuchar/i }))
      .toBeVisible()

    await userEvent.keyboard(' ')
    expect(fake.getStartCount()).toBe(2)
    await expect
      .element(screen.getByRole('button', { name: /pausar/i }))
      .toBeVisible()
  })

  it('re-anchors cursor when clicking a word and shows fallback notices for unsupported and error speech states', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Uno dos tres cuatro cinco.')
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    await userEvent.click(screen.getByTestId('word-3'))
    await expect
      .element(screen.getByTestId('word-3'))
      .toHaveAttribute('data-state', 'active')

    // Manual ArrowDown yields scroll and re-anchors forward
    await userEvent.keyboard('{ArrowDown}')
    await expect
      .element(screen.getByTestId('word-3'))
      .not.toHaveAttribute('data-state', 'active')

    fake.emitStatus('unsupported')
    await expect
      .element(screen.getByRole('status'))
      .toHaveTextContent(
        'Reconocimiento de voz no soportado en este navegador. Usa scroll manual (↑/↓) o auto-scroll constante (S).',
      )

    fake.emitStatus('error', {
      code: 'not-allowed',
      message: 'Permiso denegado',
    })
    await expect
      .element(screen.getByRole('status'))
      .toHaveTextContent(
        'Reconocimiento de voz en pausa por error (Permiso denegado). Usa scroll manual (↑/↓) o auto-scroll constante (S).',
      )
  })

  it('toggles constant-speed auto-scroll with S, adjusts font size with +/-, toggles shortcuts dialog, and exits with Esc', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Uno dos tres cuatro cinco seis.')
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    expect(fake.getStartCount()).toBe(1)

    // Toggle constant-speed auto-scroll pauses voice tracking
    await userEvent.keyboard('s')
    expect(fake.getStopCount()).toBe(1)
    await expect
      .element(screen.getByRole('button', { name: /auto-scroll/i }))
      .toHaveAttribute('aria-pressed', 'true')

    // Turning auto-scroll off leaves button aria-pressed false
    await userEvent.keyboard('s')
    await expect
      .element(screen.getByRole('button', { name: /auto-scroll/i }))
      .toHaveAttribute('aria-pressed', 'false')

    // Adjust font size via + and -
    await userEvent.keyboard('+')
    const savedAfterPlus = JSON.parse(
      localStorage.getItem('voice-teleprompter:settings') || '{}',
    )
    expect(savedAfterPlus.fontSizePx).toBe(48)

    await userEvent.keyboard('-')
    const savedAfterMinus = JSON.parse(
      localStorage.getItem('voice-teleprompter:settings') || '{}',
    )
    expect(savedAfterMinus.fontSizePx).toBe(44)

    // Shortcuts modal toggle
    await userEvent.click(screen.getByRole('button', { name: /atajos/i }))
    await expect
      .element(screen.getByRole('dialog', { name: /atajos de teclado/i }))
      .toBeVisible()

    // First Esc closes only the shortcuts modal and keeps user in prompter
    const stopsBeforeEsc = fake.getStopCount()
    await userEvent.keyboard('{Escape}')
    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()
    expect(fake.getStopCount()).toBe(stopsBeforeEsc)

    // Second Esc stops STT and returns to editor
    await userEvent.keyboard('{Escape}')
    expect(fake.getStopCount()).toBeGreaterThan(stopsBeforeEsc)
    await expect.element(screen.getByLabelText('Guion')).toBeVisible()
  })

  it('ignores keyboard shortcuts when an input control is focused', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Uno dos tres cuatro cinco.')
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    const widthSlider = screen.getByLabelText(/ancho de columna/i)
    await userEvent.click(widthSlider)
    await userEvent.keyboard('m')

    await expect
      .element(screen.getByTestId('prompter-canvas'))
      .toHaveAttribute('data-mirror', 'false')
  })

  it('confirms initial word 0 and advances active focus to word 1, then finishes with no active word on the last word', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, '¿Sabías esto ahora?')
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    await expect
      .element(screen.getByTestId('word-0'))
      .toHaveAttribute('data-state', 'active')

    fake.emitTranscript({
      finalText: '',
      interimText: 'sabías',
      timestamp: Date.now(),
    })

    await expect
      .element(screen.getByTestId('word-0'))
      .toHaveAttribute('data-state', 'read')
    await expect
      .element(screen.getByTestId('word-0'))
      .toHaveAttribute('data-recognized-recent', 'true')
    await expect
      .element(screen.getByTestId('word-1'))
      .toHaveAttribute('data-state', 'active')

    fake.emitTranscript({
      finalText: 'sabías esto ahora',
      interimText: '',
      timestamp: Date.now() + 100,
    })

    await expect
      .element(screen.getByTestId('word-0'))
      .toHaveAttribute('data-state', 'read')
    await expect
      .element(screen.getByTestId('word-1'))
      .toHaveAttribute('data-state', 'read')
    await expect
      .element(screen.getByTestId('word-2'))
      .toHaveAttribute('data-state', 'read')
    await expect
      .element(screen.getByTestId('word-2'))
      .toHaveAttribute('data-recognized-recent', 'true')
    await expect
      .element(screen.getByTestId('word-0'))
      .not.toHaveAttribute('data-state', 'active')
    await expect
      .element(screen.getByTestId('word-1'))
      .not.toHaveAttribute('data-state', 'active')
    await expect
      .element(screen.getByTestId('word-2'))
      .not.toHaveAttribute('data-state', 'active')
  })

  it('clears recent recognition marker and returns to pending highlight on word click and ArrowDown', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Uno dos tres cuatro cinco.')
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    fake.emitTranscript({
      finalText: '',
      interimText: 'dos tres',
      timestamp: Date.now(),
    })

    await expect
      .element(screen.getByTestId('word-2'))
      .toHaveAttribute('data-state', 'read')
    await expect
      .element(screen.getByTestId('word-2'))
      .toHaveAttribute('data-recognized-recent', 'true')
    await expect
      .element(screen.getByTestId('word-3'))
      .toHaveAttribute('data-state', 'active')

    await userEvent.click(screen.getByTestId('word-1'))
    await expect
      .element(screen.getByTestId('word-1'))
      .toHaveAttribute('data-state', 'active')
    await expect
      .element(screen.getByTestId('word-2'))
      .not.toHaveAttribute('data-recognized-recent')

    await userEvent.keyboard('{ArrowDown}')
    await expect
      .element(screen.getByTestId('word-1'))
      .not.toHaveAttribute('data-state', 'active')
    await expect
      .element(screen.getByTestId('word-2'))
      .not.toHaveAttribute('data-recognized-recent')
  })
})
