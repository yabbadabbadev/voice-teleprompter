import { describe, it, expect, beforeEach } from 'vitest'
import { userEvent } from 'vitest/browser'
import { mount } from '@yabbadabbadev/pepito/react'
import { App } from '../src/App'
import { createFakeSpeechProvider } from './helpers/fakeSpeechProvider'
import '../src/styles/tokens.css'
import '../src/styles/app.css'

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

  it('hides timeline rail and HUD clock for plain scripts', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    await userEvent.fill(screen.getByLabelText('Guion'), 'Hola mundo.')
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()
    await expect
      .element(screen.getByTestId('timeline-rail'))
      .not.toBeInTheDocument()
    await expect
      .element(screen.getByTestId('hud-timeline-clock'))
      .not.toBeInTheDocument()
  })

  it('renders timeline rail, clock, inline headers, and cues without tokenizing them', async () => {
    const fake = createFakeSpeechProvider()
    const timedScript = [
      '## [0:00-0:10] Apertura · A cámara',
      '> Placa: DEMO',
      'Uno dos tres.',
      '',
      '## [0:10-0:20] Desarrollo · Voz en off',
      'Cuatro cinco.',
      '',
      '## [0:20] Placa final',
      '> Fundido',
    ].join('\n')

    const screen = await mount(<App speechProvider={fake.provider} />)
    await userEvent.fill(screen.getByLabelText('Guion'), timedScript)
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    await expect.element(screen.getByTestId('timeline-rail')).toBeVisible()
    await expect.element(screen.getByTestId('hud-timeline-clock')).toBeVisible()
    await expect.element(screen.getByText('Placa: DEMO')).toBeVisible()
    await expect.element(screen.getByText('Fundido')).toBeVisible()
    await expect.element(screen.getByText(/Placa final/i).first()).toBeVisible()

    // Only spoken words ("Uno dos tres Cuatro cinco" = 5) receive word-* test ids
    expect(document.querySelectorAll('[data-testid^="word-"]').length).toBe(5)
  })

  it('keeps the clock running when listening is paused, resets on button click, and syncs on tick click', async () => {
    const fake = createFakeSpeechProvider()
    const timedScript = [
      '## [0:00-0:10] Apertura',
      'Uno dos.',
      '',
      '## [0:10-0:30] Demo',
      'Tres cuatro.',
    ].join('\n')

    const screen = await mount(<App speechProvider={fake.provider} />)
    await userEvent.fill(screen.getByLabelText('Guion'), timedScript)
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    await expect.element(screen.getByTestId('hud-clock-value')).toBeVisible()

    // Pause listening; clock must keep advancing
    await userEvent.keyboard(' ')
    expect(fake.getStopCount()).toBe(1)
    await expect
      .element(screen.getByTestId('hud-clock-value'))
      .toMatchTextContent(/^0:0[1-9] \/ 0:30$/)

    // Reset clock returns to 0:00
    await userEvent.click(
      screen.getByRole('button', { name: /reiniciar reloj/i }),
    )
    await expect
      .element(screen.getByTestId('hud-clock-value'))
      .toHaveTextContent('0:00 / 0:30')

    // Clicking timeline tick 1 jumps cursor to section 1 first word and syncs clock
    await userEvent.click(screen.getByTestId('timeline-tick-1'))
    await expect
      .element(screen.getByTestId('word-2'))
      .toHaveAttribute('data-state', 'active')
    await expect
      .element(screen.getByTestId('hud-clock-value'))
      .toMatchTextContent(/^0:1\d \/ 0:30$/)
  })

  it('keeps TimelineRail un-flipped, flips inline cues with mirror mode, and keeps HUD clock at opacity 1 when dimmed', async () => {
    const fake = createFakeSpeechProvider()
    const timedScript = [
      '## [0:00-0:15] Apertura · A cámara',
      '> Nota visual',
      'Uno dos tres.',
    ].join('\n')

    const screen = await mount(<App speechProvider={fake.provider} />)
    await userEvent.fill(screen.getByLabelText('Guion'), timedScript)
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    // Toggle mirror mode
    await userEvent.keyboard('m')
    await expect
      .element(screen.getByTestId('prompter-canvas'))
      .toHaveAttribute('data-mirror', 'true')

    const content = document.querySelector('.prompter-content')!
    const rail = document.querySelector('[data-testid="timeline-rail"]')!
    const headerCard = document.querySelector('.prompter-section-header')!
    const cueEl = document.querySelector('.prompter-cue')!
    expect(content.contains(rail)).toBe(false)
    expect(content.contains(headerCard)).toBe(true)
    expect(content.contains(cueEl)).toBe(true)

    // Listening status dims .prompter-hud groups, NOT .hud-timeline-clock
    fake.emitStatus('listening')
    await expect
      .element(document.querySelector('.prompter-hud') as HTMLElement)
      .toHaveAttribute('data-dimmed', 'true')

    const clockEl = document.querySelector(
      '[data-testid="hud-timeline-clock"]',
    ) as HTMLElement
    expect(clockEl.closest('.hud-group')).toBeNull()
    expect(getComputedStyle(clockEl).opacity).toBe('1')
  })

  it('hides the pace badge while reading pre-header spoken text', async () => {
    const fake = createFakeSpeechProvider()
    const timedScript = [
      'Antes de empezar.',
      '',
      '## [0:10-0:20] Inicio',
      'Ya estamos dentro.',
    ].join('\n')

    const screen = await mount(<App speechProvider={fake.provider} />)
    await userEvent.fill(screen.getByLabelText('Guion'), timedScript)
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    await expect.element(screen.getByTestId('hud-clock-value')).toBeVisible()
    await expect
      .element(screen.getByTestId('hud-pace-badge'))
      .not.toBeInTheDocument()

    // Jump into timed section -> pace badge appears
    await userEvent.click(screen.getByTestId('timeline-tick-0'))
    await expect.element(screen.getByTestId('hud-pace-badge')).toBeVisible()
  })

  it('keeps mirrored text clear of TimelineRail, keeps TimelineRail below wrapped HUD, and orders cue-only sections after pre-header text', async () => {
    const fake = createFakeSpeechProvider()
    const script = [
      'Texto previo.',
      '',
      '## [0:10] Pausa visual',
      '> Entra título',
      '',
      '## [0:20] Inicio',
      'Hola mundo aquí y allá para ocupar todo el ancho disponible en pantalla.',
    ].join('\n')

    const screen = await mount(<App speechProvider={fake.provider} />)
    await userEvent.fill(screen.getByLabelText('Guion'), script)
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    // 1. Document order: pre-header block < cue-only section < first spoken section
    const preHeaderEl = document.querySelector('[data-block-index="0"]')!
    const orphanHeaderEl = document.querySelector('[data-section-index="0"]')!
    const inicioHeaderEl = document.querySelector('[data-section-index="1"]')!
    expect(
      preHeaderEl.compareDocumentPosition(orphanHeaderEl) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      orphanHeaderEl.compareDocumentPosition(inicioHeaderEl) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // 2. Mirror mode: .prompter-content must remain clear of .timeline-rail on the left
    await userEvent.keyboard('m')
    const widthSlider = screen.getByLabelText(/ancho de columna/i)
    await userEvent.fill(widthSlider, '1000')
    await expect
      .element(screen.getByTestId('prompter-canvas'))
      .toHaveAttribute('data-mirror', 'true')

    const railRect = document
      .querySelector('[data-testid="timeline-rail"]')!
      .getBoundingClientRect()
    const contentEl = document.querySelector('.prompter-content')!
    const firstBlockRect = contentEl
      .querySelector('.prompter-block')!
      .getBoundingClientRect()
    expect(firstBlockRect.left).toBeGreaterThanOrEqual(railRect.right)

    // 3. Wrapped HUD: TimelineRail top must sit strictly below HUD bottom
    const hudRect = document
      .querySelector('.prompter-hud')!
      .getBoundingClientRect()
    expect(railRect.top).toBeGreaterThanOrEqual(hudRect.bottom)
  })
})
