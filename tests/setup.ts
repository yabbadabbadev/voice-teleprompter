import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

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

afterEach(() => {
  cleanup();
});
