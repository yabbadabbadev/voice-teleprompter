import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { mount } from '@yabbadabbadev/pepito/react'
import '../src/styles/tokens.css'
import '../src/styles/app.css'
import { App } from '../src/App'
import { createFakeSpeechProvider } from './helpers/fakeSpeechProvider'

function dispatchPointerEvent(
  target: Element,
  type: 'pointerdown' | 'pointerup',
  clientX: number,
  clientY: number,
) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX,
      clientY,
      pointerId: 1,
      button: 0,
    }),
  )
}

describe('Visual ES-ISO Keyboard Shortcuts Modal (outside-in)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(async () => {
    await page.viewport(1280, 720)
  })

  it('opens a native <dialog> without redundant role="dialog" when clicking ? in EditorView', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const trigger = screen.getByRole('button', { name: /atajos de teclado/i })
    await userEvent.click(trigger)

    const dialog = document.querySelector('dialog')
    expect(dialog).not.toBeNull()
    expect(dialog?.hasAttribute('open')).toBe(true)
    expect(dialog?.hasAttribute('role')).toBe(false)
    expect(dialog?.hasAttribute('aria-modal')).toBe(false)
    expect(dialog?.getAttribute('closedby')).toBe('any')

    await expect
      .element(
        screen.getByRole('heading', { level: 1, name: /atajos de teclado/i }),
      )
      .toBeVisible()
  })

  it('inserts ? normally inside the editor textarea without opening the modal', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, '')
    await userEvent.click(textarea)
    await userEvent.keyboard('¿Cómo estás?')

    await expect.element(textarea).toHaveValue('¿Cómo estás?')
    expect(document.querySelector('dialog[open]')).toBeNull()
  })

  it('opens via ? inside PrompterView and closes only the modal on Esc without exiting to Editor', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    await userEvent.fill(
      screen.getByLabelText('Guion'),
      'Uno dos tres cuatro cinco.',
    )
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )
    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()

    // Open via ? button
    await userEvent.click(
      screen.getByRole('button', { name: /atajos de teclado/i }),
    )
    const dialog = document.querySelector('dialog')
    expect(dialog?.hasAttribute('open')).toBe(true)

    // Esc closes ONLY the modal and keeps user in PrompterView
    const stopsBeforeEsc = fake.getStopCount()
    await userEvent.keyboard('{Escape}')
    expect(dialog?.hasAttribute('open')).toBe(false)
    expect(fake.getStopCount()).toBe(stopsBeforeEsc)
    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()

    // Open via ? keyboard shortcut inside PrompterView
    await userEvent.keyboard('?')
    expect(dialog?.hasAttribute('open')).toBe(true)

    // Esc closes only the modal again
    await userEvent.keyboard('{Escape}')
    expect(dialog?.hasAttribute('open')).toBe(false)
    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()

    // Pressing Esc now exits PrompterView back to EditorView
    await userEvent.keyboard('{Escape}')
    await expect.element(screen.getByLabelText('Guion')).toBeVisible()
  })

  it('renders interactive ES-ISO keyboard buttons including Ñ and updates detail callout on click/focus', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    await userEvent.click(
      screen.getByRole('button', { name: /atajos de teclado/i }),
    )

    const region = screen.getByRole('region', {
      name: /diagrama de teclado es-iso/i,
    })
    await expect.element(region).toBeVisible()
    expect(region.element().getAttribute('tabindex')).toBe('0')

    // Confirm Ñ is visible in the ES-ISO layout
    await expect.element(region.getByText('Ñ', { exact: true })).toBeVisible()

    const expectedKeys = [
      'Esc',
      'R',
      'S',
      'D',
      'M',
      'Espacio',
      '↑',
      '↓',
      '+',
      '-',
      'Enter',
      '?',
    ]
    const buttons = Array.from(
      region.element().querySelectorAll('button[data-shortcut-id]'),
    )
    const buttonLabels = buttons.map((btn) =>
      btn.textContent?.trim().replace(/\s+/g, ' '),
    )
    for (const label of expectedKeys) {
      expect(
        buttonLabels.some(
          (text) => text === label || text?.startsWith(`${label} `),
        ),
        `Expected bound key button for "${label}" in [${buttonLabels.join(', ')}]`,
      ).toBe(true)
    }

    // Click M key and verify detail area updates
    const mButton = buttons.find((btn) => btn.textContent?.trim() === 'M')
    expect(mButton).toBeDefined()
    await userEvent.click(mButton!)

    const detail = screen.getByTestId('shortcut-detail')
    await expect
      .element(detail)
      .toHaveTextContent('M Espejo horizontal Prompter')

    // Focus R key and verify detail area updates
    const rButton = buttons.find(
      (btn) => btn.textContent?.trim() === 'R',
    ) as HTMLElement
    expect(rButton).toBeDefined()
    rButton.focus()
    await expect
      .element(detail)
      .toHaveTextContent('R Reiniciar bloque actual Prompter')
  })

  it('supports light dismiss outside the dialog rect, ignores inside-to-outside drags, and returns focus', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const trigger = screen
      .getByRole('button', { name: /atajos de teclado/i })
      .element() as HTMLButtonElement
    trigger.focus()
    await userEvent.click(trigger)

    const dialog = document.querySelector('dialog') as HTMLDialogElement
    expect(dialog.open).toBe(true)

    const rect = dialog.getBoundingClientRect()
    const insideX = rect.left + rect.width / 2
    const insideY = rect.top + rect.height / 2
    const outsideX = Math.max(2, rect.left - 24)
    const outsideY = Math.max(2, rect.top - 24)

    // Dragging from inside to outside must NOT close the modal
    dispatchPointerEvent(dialog, 'pointerdown', insideX, insideY)
    dispatchPointerEvent(dialog, 'pointerup', outsideX, outsideY)
    expect(dialog.open).toBe(true)

    // Native light dismiss: click outside the dialog rect closes it and returns focus
    await userEvent.click(dialog, {
      position: { x: -20, y: 20 },
      force: true,
    })
    expect(dialog.open).toBe(false)
    expect(document.activeElement).toBe(trigger)
  })

  it('closes on outside pointerdown+pointerup via Safari fallback when closedBy is missing', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(
      HTMLDialogElement.prototype,
      'closedBy',
    )
    if (descriptor?.configurable) {
      delete (HTMLDialogElement.prototype as { closedBy?: string }).closedBy
    }

    try {
      const fake = createFakeSpeechProvider()
      const screen = await mount(<App speechProvider={fake.provider} />)

      const trigger = screen
        .getByRole('button', { name: /atajos de teclado/i })
        .element() as HTMLButtonElement
      await userEvent.click(trigger)

      const dialog = document.querySelector('dialog') as HTMLDialogElement
      expect(dialog.open).toBe(true)

      const rect = dialog.getBoundingClientRect()
      const insideX = rect.left + rect.width / 2
      const insideY = rect.top + rect.height / 2
      const outsideX = Math.max(1, rect.left - 16)
      const outsideY = Math.max(1, rect.top - 16)

      // Drag from inside to outside must NOT close
      dispatchPointerEvent(dialog, 'pointerdown', insideX, insideY)
      dispatchPointerEvent(dialog, 'pointerup', outsideX, outsideY)
      expect(dialog.open).toBe(true)

      // Full click outside must close
      dispatchPointerEvent(dialog, 'pointerdown', outsideX, outsideY)
      dispatchPointerEvent(dialog, 'pointerup', outsideX, outsideY)
      expect(dialog.open).toBe(false)
    } finally {
      if (descriptor) {
        Object.defineProperty(
          HTMLDialogElement.prototype,
          'closedBy',
          descriptor,
        )
      }
    }
  })

  it('causes zero page-level horizontal overflow when open at 320x568 mobile viewport', async () => {
    await page.viewport(320, 568)
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    await userEvent.click(
      screen.getByRole('button', { name: /atajos de teclado/i }),
    )

    const dialog = document.querySelector('dialog') as HTMLDialogElement
    expect(dialog.open).toBe(true)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    )
    expect(dialog.getBoundingClientRect().width).toBeLessThanOrEqual(
      window.innerWidth,
    )
  })
})
