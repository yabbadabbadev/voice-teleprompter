import { describe, it, expect, beforeEach } from 'vitest'
import { userEvent } from 'vitest/browser'
import { mount } from '@yabbadabbadev/pepito/react'
import { App } from '../src/App'
import { formatAppVersion } from '../src/core/appVersion'
import { createFakeSpeechProvider } from './helpers/fakeSpeechProvider'

describe('Editor flow (outside-in)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('updates live block/word counts, persists script across remounts, and enables Iniciar Prompter', async () => {
    const fake = createFakeSpeechProvider()
    const scriptText =
      'Primera frase gancho\n\nSegunda frase con cuatro palabras'
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, scriptText)

    await expect.element(textarea).toHaveValue(scriptText)
    await expect.element(screen.getByText(/2 bloques/i)).toBeVisible()
    await expect.element(screen.getByText(/8 palabras/i)).toBeVisible()

    const startButton = screen.getByRole('button', {
      name: /Iniciar Prompter/i,
    })
    await expect.element(startButton).toBeEnabled()

    // Unmount and remount to confirm localStorage persistence
    await screen.unmount()
    const remounted = await mount(<App speechProvider={fake.provider} />)
    await expect.element(remounted.getByLabelText('Guion')).toHaveValue(scriptText)
    await expect.element(remounted.getByText(/2 bloques/i)).toBeVisible()
    await expect.element(remounted.getByText(/8 palabras/i)).toBeVisible()

    await userEvent.click(
      remounted.getByRole('button', { name: /Iniciar Prompter/i }),
    )
    await expect
      .element(remounted.getByTestId('prompter-canvas'))
      .toBeVisible()
    expect(fake.getStartCount()).toBe(1)
  })

  it('disables Iniciar Prompter and ignores Ctrl+Enter / Meta+Enter when script has zero tokens', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, '   ---   ')

    await expect.element(screen.getByText(/0 bloques/i)).toBeVisible()
    await expect.element(screen.getByText(/0 palabras/i)).toBeVisible()
    await expect
      .element(screen.getByRole('button', { name: /Iniciar Prompter/i }))
      .toBeDisabled()

    await userEvent.click(textarea)
    await userEvent.keyboard('{Control>}{Enter}{/Control}')
    await userEvent.keyboard('{Meta>}{Enter}{/Meta}')

    await expect.element(textarea).toBeVisible()
    expect(fake.getStartCount()).toBe(0)
  })

  it('starts prompter on Ctrl+Enter and Meta+Enter when script has tokens', async () => {
    const fake = createFakeSpeechProvider()
    const screen = await mount(<App speechProvider={fake.provider} />)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Hola mundo')
    await userEvent.click(textarea)
    await userEvent.keyboard('{Control>}{Enter}{/Control}')

    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()
    expect(fake.getStartCount()).toBe(1)

    await userEvent.keyboard('{Escape}')
    await expect.element(screen.getByLabelText('Guion')).toBeVisible()

    await userEvent.click(screen.getByLabelText('Guion'))
    await userEvent.keyboard('{Meta>}{Enter}{/Meta}')

    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()
    expect(fake.getStartCount()).toBe(2)
  })

  it('shows the build version in the editor footer and hides it in the prompter view', async () => {
    const fake = createFakeSpeechProvider()
    const expectedVersion = formatAppVersion(__APP_VERSION__, __APP_COMMIT_SHA__)
    const screen = await mount(<App speechProvider={fake.provider} />)

    const versionBadge = screen.getByText(expectedVersion)
    await expect.element(versionBadge).toBeVisible()
    await expect
      .element(versionBadge)
      .toHaveAttribute('title', `Versión de la compilación: ${expectedVersion}`)

    const textarea = screen.getByLabelText('Guion')
    await userEvent.fill(textarea, 'Hola mundo')
    await userEvent.click(screen.getByRole('button', { name: /Iniciar Prompter/i }))

    await expect.element(screen.getByTestId('prompter-canvas')).toBeVisible()
    await expect.element(screen.getByText(expectedVersion)).not.toBeInTheDocument()
  })
})
