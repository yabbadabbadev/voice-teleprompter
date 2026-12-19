import { createElement } from 'react'
import { describe, it, expect } from 'vitest'
import { mount } from '@yabbadabbadev/pepito/react'
import { App } from '../src/App'
import type { SpeechStatus } from '../src/core/types'

describe('scaffold smoke', () => {
  it('supports core speech status union', () => {
    const status: SpeechStatus = 'idle'
    expect(status).toBe('idle')
  })

  it('renders App heading in Chromium', async () => {
    const screen = await mount(createElement(App))
    await expect
      .element(screen.getByRole('heading', { name: 'Voice Teleprompter' }))
      .toBeVisible()
  })
})
