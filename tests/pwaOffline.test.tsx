import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { mount } from '@yabbadabbadev/pepito/react'
import '../src/styles/tokens.css'
import '../src/styles/app.css'
import { App } from '../src/App'
import { createFakeSpeechProvider } from './helpers/fakeSpeechProvider'

function setNavigatorOnline(online: boolean): () => void {
  const originalDescriptor = Object.getOwnPropertyDescriptor(
    Navigator.prototype,
    'onLine',
  )
  const ownDescriptor = Object.getOwnPropertyDescriptor(navigator, 'onLine')

  Object.defineProperty(navigator, 'onLine', {
    configurable: true,
    get: () => online,
  })
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))

  return () => {
    if (ownDescriptor) {
      Object.defineProperty(navigator, 'onLine', ownDescriptor)
    } else if (originalDescriptor) {
      delete (navigator as { onLine?: boolean }).onLine
    }
    window.dispatchEvent(new Event(navigator.onLine ? 'online' : 'offline'))
  }
}

describe('PWA offline status indicator (outside-in)', () => {
  let restoreOnline: (() => void) | null = null

  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(async () => {
    if (restoreOnline) {
      restoreOnline()
      restoreOnline = null
    }
    await page.viewport(1280, 720)
  })

  it('shows an accessible offline notice in Editor while keeping editing functional and clears it when back online', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    await expect
      .element(screen.getByRole('status'))
      .not.toBeInTheDocument()

    restoreOnline = setNavigatorOnline(false)

    const offlineNotice = screen.getByRole('status')
    await expect.element(offlineNotice).toBeVisible()
    const noticeText = offlineNotice.element().textContent ?? ''
    expect(noticeText).toMatch(/sin conexión/i)
    expect(noticeText).toMatch(/auto-scroll/i)
    expect(noticeText).toMatch(/voz/i)

    // Editing remains fully functional while offline
    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Frase editada sin conexión a internet.')
    await expect
      .element(screen.getByText('6 palabras'))
      .toBeVisible()
    await expect
      .element(screen.getByRole('button', { name: /iniciar prompter/i }))
      .toBeEnabled()

    restoreOnline()
    restoreOnline = null

    await expect
      .element(screen.getByRole('status'))
      .not.toBeInTheDocument()
  })

  it('shows an accessible offline notice in Prompter while keeping auto-scroll functional and clears it when back online', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    await userEvent.fill(
      screen.getByLabelText('Guion'),
      'Uno dos tres cuatro cinco seis.',
    )
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )
    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()

    await expect
      .element(screen.getByRole('status'))
      .not.toBeInTheDocument()

    restoreOnline = setNavigatorOnline(false)

    const offlineNotice = screen.getByRole('status')
    await expect.element(offlineNotice).toBeVisible()
    expect(offlineNotice.element().textContent ?? '').toMatch(/sin conexión/i)

    // Auto-scroll remains functional while offline
    await userEvent.keyboard('s')
    await expect
      .element(screen.getByRole('button', { name: /auto-scroll/i }))
      .toHaveAttribute('aria-pressed', 'true')

    restoreOnline()
    restoreOnline = null

    await expect
      .element(screen.getByText(/sin conexión/i))
      .not.toBeInTheDocument()
  })

  it('does not overflow horizontally at 320x568 when offline notice is visible in Editor and Prompter', async () => {
    await page.viewport(320, 568)
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    restoreOnline = setNavigatorOnline(false)

    await expect.element(screen.getByRole('status')).toBeVisible()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    )

    await userEvent.fill(
      screen.getByLabelText('Guion'),
      'Guion compacto para probar el aviso offline en pantalla pequeña.',
    )
    await userEvent.click(
      screen.getByRole('button', { name: /iniciar prompter/i }),
    )

    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()
    await expect.element(screen.getByRole('status')).toBeVisible()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    )

    // Ensure offline notice and speech fallback notice do not overlap when both render
    fake.emitStatus('error', {
      code: 'network',
      message: 'Sin red',
    })
    await expect
      .element(screen.getByText(/reconocimiento de voz en pausa/i))
      .toBeVisible()
    const statuses = Array.from(document.querySelectorAll('[role="status"]'))
    expect(statuses.length).toBe(2)
    const rects = statuses.map((el) => el.getBoundingClientRect())
    const verticalOverlap =
      Math.min(rects[0].bottom, rects[1].bottom) -
      Math.max(rects[0].top, rects[1].top)
    expect(verticalOverlap).toBeLessThanOrEqual(0)
  })
})
