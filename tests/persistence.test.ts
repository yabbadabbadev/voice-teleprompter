import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  DEFAULT_SCRIPT,
  DEFAULT_SETTINGS,
  loadScript,
  saveScript,
  loadSettings,
  saveSettings,
} from '../src/storage/persistence';
import { parseScript } from '../src/core/scriptParser';

// Node 25+ defines a global `localStorage` getter that returns `undefined` unless
// `--localstorage-file` is passed, which causes Vitest 3.x's jsdom populateGlobal
// to skip copying `dom.window.localStorage` onto `globalThis`.
if (typeof globalThis.localStorage === 'undefined') {
  const jsdomWindow = (
    globalThis as { jsdom?: { window?: { localStorage?: Storage } } }
  ).jsdom?.window;
  if (jsdomWindow?.localStorage) {
    Object.defineProperty(globalThis, 'localStorage', {
      value: jsdomWindow.localStorage,
      configurable: true,
      writable: true,
    });
  }
}

describe('persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('returns default script and settings when storage is empty', () => {
    expect(loadScript()).toBe(DEFAULT_SCRIPT);
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(parseScript(DEFAULT_SCRIPT).blocks.length).toBeGreaterThanOrEqual(2);
  });

  it('persists and reloads script and settings', () => {
    saveScript('Gancho 1\n\nGancho 2');
    saveSettings({ ...DEFAULT_SETTINGS, fontSizePx: 56, mirror: true });
    expect(localStorage.getItem('voice-teleprompter:script')).toBe('Gancho 1\n\nGancho 2');
    expect(loadScript()).toBe('Gancho 1\n\nGancho 2');
    expect(loadSettings()).toMatchObject({ fontSizePx: 56, mirror: true });
  });

  it('preserves explicitly saved empty script string', () => {
    saveScript('');
    expect(loadScript()).toBe('');
  });

  it('recovers gracefully from corrupted JSON in localStorage', () => {
    localStorage.setItem('voice-teleprompter:settings', '{bad json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('falls back per-field when stored settings are partial, non-object, or invalid', () => {
    localStorage.setItem('voice-teleprompter:settings', JSON.stringify(['not-an-object']));
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);

    localStorage.setItem(
      'voice-teleprompter:settings',
      JSON.stringify({
        fontSizePx: 'grande',
        columnWidthPx: -10,
        lineHeight: 0,
        readingZonePercent: 150,
        mirror: 'true',
        autoScrollPxPerSec: -5,
        lang: '   ',
      })
    );
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);

    localStorage.setItem(
      'voice-teleprompter:settings',
      JSON.stringify({
        fontSizePx: 52,
        mirror: true,
        lang: 'es-419',
      })
    );
    expect(loadSettings()).toEqual({
      ...DEFAULT_SETTINGS,
      fontSizePx: 52,
      mirror: true,
      lang: 'es-419',
    });
  });

  it('handles localStorage read/write exceptions gracefully', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });

    expect(() => saveScript('hola')).not.toThrow();
    expect(() => saveSettings(DEFAULT_SETTINGS)).not.toThrow();
    expect(loadScript()).toBe(DEFAULT_SCRIPT);
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});
