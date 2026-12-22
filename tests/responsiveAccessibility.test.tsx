import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { mount } from '@yabbadabbadev/pepito/react'
import '../src/styles/tokens.css'
import '../src/styles/app.css'
import { App } from '../src/App'
import { createFakeSpeechProvider } from './helpers/fakeSpeechProvider'

describe('Responsive & Accessible UI (outside-in)', () => {
  const originalTitle = document.title

  beforeEach(() => {
    localStorage.clear()
    document.title = originalTitle
  })

  afterEach(async () => {
    await page.viewport(1280, 720)
    document.title = originalTitle
  })

  it('updates document.title between Editor and Prompter modes', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    expect(document.title).toBe('Editor | Voice Teleprompter')
    await expect
      .element(screen.getByRole('heading', { level: 1 }))
      .toBeVisible()

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Primera frase de prueba para el prompter.')
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()
    expect(document.title).toBe('Prompter | Voice Teleprompter')
    await expect
      .element(screen.getByRole('heading', { level: 1, name: /prompter/i }))
      .toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /editar/i }))
    await expect.element(screen.getByLabelText('Guion')).toBeVisible()
    expect(document.title).toBe('Editor | Voice Teleprompter')
  })

  it('associates explicit <label for/id> elements with the editor textarea and prompter range sliders', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion').element() as HTMLTextAreaElement
    expect(textarea.id).toBe('script-editor')
    const editorLabel = document.querySelector(`label[for="${textarea.id}"]`)
    expect(editorLabel).not.toBeNull()
    expect(textarea.getAttribute('aria-describedby')).toBeTruthy()
    const describedByIds = (textarea.getAttribute('aria-describedby') ?? '')
      .trim()
      .split(/\s+/)
    for (const id of describedByIds) {
      expect(document.getElementById(id)).not.toBeNull()
    }

    await userEvent.fill(
      screen.getByLabelText('Guion'),
      'Texto para comprobar controles.',
    )
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    const speedSlider = screen
      .getByLabelText(/velocidad de auto-scroll/i)
      .element() as HTMLInputElement
    expect(speedSlider.type).toBe('range')
    expect(speedSlider.id).toBeTruthy()
    expect(
      document.querySelector(`label[for="${speedSlider.id}"]`),
    ).not.toBeNull()
    expect(speedSlider.hasAttribute('aria-label')).toBe(false)

    const widthSlider = screen
      .getByLabelText(/ancho de columna/i)
      .element() as HTMLInputElement
    expect(widthSlider.type).toBe('range')
    expect(widthSlider.id).toBeTruthy()
    expect(
      document.querySelector(`label[for="${widthSlider.id}"]`),
    ).not.toBeNull()
    expect(widthSlider.hasAttribute('aria-label')).toBe(false)
  })

  it('renders EditorView and PrompterView without horizontal overflow at 320x568 viewport', async () => {
    await page.viewport(320, 568)
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    await expect.element(screen.getByLabelText('Guion')).toBeVisible()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    )

    await userEvent.fill(
      screen.getByLabelText('Guion'),
      'Hola mundo desde una pantalla móvil pequeña con palabras extensas.',
    )
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    )
    const hud = document.querySelector('.prompter-hud') as HTMLElement
    expect(hud.scrollWidth).toBeLessThanOrEqual(hud.clientWidth)
    const scrollContainer = document.querySelector(
      '.prompter-scroll',
    ) as HTMLElement
    expect(scrollContainer.scrollWidth).toBeLessThanOrEqual(
      scrollContainer.clientWidth,
    )
    // Confirm the visually-hidden utility hides the heading visually while keeping it accessible
    const prompterHeading = screen
      .getByRole('heading', { level: 1, name: /prompter/i })
      .element() as HTMLElement
    expect(prompterHeading.classList.contains('visually-hidden')).toBe(true)
    expect(prompterHeading.getBoundingClientRect().width).toBeLessThanOrEqual(1)
  })

  it('ensures all interactive buttons in Editor and Prompter HUD meet >= 24x24px target size', async () => {
    await page.viewport(1280, 720)
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    await userEvent.fill(
      screen.getByLabelText('Guion'),
      'Comprobando tamaños mínimos táctiles.',
    )

    const editorButtons = Array.from(
      document.querySelectorAll('.editor-view button'),
    )
    expect(editorButtons.length).toBeGreaterThan(0)
    for (const button of editorButtons) {
      const rect = button.getBoundingClientRect()
      expect(
        rect.width,
        `Editor button "${button.textContent?.trim() || button.getAttribute('aria-label')}" width`,
      ).toBeGreaterThanOrEqual(24)
      expect(
        rect.height,
        `Editor button "${button.textContent?.trim() || button.getAttribute('aria-label')}" height`,
      ).toBeGreaterThanOrEqual(24)
    }

    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )
    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()

    const hudButtons = Array.from(
      document.querySelectorAll('.prompter-hud button'),
    )
    expect(hudButtons.length).toBeGreaterThan(0)
    for (const button of hudButtons) {
      const rect = button.getBoundingClientRect()
      expect(
        rect.width,
        `HUD button "${button.textContent?.trim() || button.getAttribute('aria-label')}" width`,
      ).toBeGreaterThanOrEqual(24)
      expect(
        rect.height,
        `HUD button "${button.textContent?.trim() || button.getAttribute('aria-label')}" height`,
      ).toBeGreaterThanOrEqual(24)
    }

    // Verify coarse-pointer --target-size (44px) is not overridden by .hud-button-compact
    document.documentElement.style.setProperty('--target-size', '44px')
    try {
      const compactButtons = Array.from(
        document.querySelectorAll('.hud-button-compact'),
      )
      expect(compactButtons.length).toBeGreaterThan(0)
      for (const button of compactButtons) {
        const rect = button.getBoundingClientRect()
        expect(
          rect.width,
          `Compact HUD button "${button.textContent?.trim() || button.getAttribute('aria-label')}" coarse width`,
        ).toBeGreaterThanOrEqual(44)
        expect(
          rect.height,
          `Compact HUD button "${button.textContent?.trim() || button.getAttribute('aria-label')}" coarse height`,
        ).toBeGreaterThanOrEqual(44)
      }
    } finally {
      document.documentElement.style.removeProperty('--target-size')
    }
  })

  it('disables the recognized-word flash animation when prefers-reduced-motion is reduce', async () => {
    const session = cdp() as {
      send(method: string, params?: Record<string, unknown>): Promise<unknown>
    }
    await session.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    })
    try {
      const fake = createFakeSpeechProvider()
      const screen = await mount(<App speechProvider={fake.provider} />)

      await userEvent.fill(screen.getByLabelText('Guion'), '¿Sabías esto ahora?')
      await userEvent.click(
        screen.getByRole('button', { name: /iniciar prompter/i }),
      )

      fake.emitTranscript({
        finalText: '',
        interimText: 'sabías',
        timestamp: Date.now(),
      })

      const word0 = screen.getByTestId('word-0')
      await expect.element(word0).toHaveAttribute('data-state', 'read')
      await expect
        .element(word0)
        .toHaveAttribute('data-recognized-recent', 'true')
      expect(getComputedStyle(word0.element()).animationName).toBe('none')
    } finally {
      await session.send('Emulation.setEmulatedMedia', { features: [] })
    }
  })
})
