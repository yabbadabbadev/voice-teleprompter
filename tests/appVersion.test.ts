import { describe, it, expect } from 'vitest'
import { formatAppVersion } from '../src/core/appVersion'

describe('formatAppVersion', () => {
  it('formats semver with a 7-char lowercase short SHA', () => {
    expect(formatAppVersion('0.1.0', '88d896d1234567890')).toBe('v0.1.0+88d896d')
    expect(formatAppVersion('0.1.0', '  88D896DFA12\n')).toBe('v0.1.0+88d896d')
  })

  it('strips a leading v and surrounding whitespace from version', () => {
    expect(formatAppVersion(' v0.1.0 ', '88d896d')).toBe('v0.1.0+88d896d')
    expect(formatAppVersion('v0.2.0')).toBe('v0.2.0')
  })

  it('omits the SHA suffix when SHA is missing, blank, or non-hex', () => {
    expect(formatAppVersion('0.1.0')).toBe('v0.1.0')
    expect(formatAppVersion('0.1.0', '')).toBe('v0.1.0')
    expect(formatAppVersion('0.1.0', '   ')).toBe('v0.1.0')
    expect(formatAppVersion('0.1.0', 'unknown')).toBe('v0.1.0')
  })

  it('exposes valid Vite define globals in test runtime', () => {
    expect(__APP_VERSION__).toMatch(/^\d+\.\d+\.\d+/)
    expect(__APP_COMMIT_SHA__).toMatch(/^([0-9a-f]{7})?$/)
  })
})
