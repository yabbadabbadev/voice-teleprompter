import { createElement } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '../src/App';
import type { SpeechStatus } from '../src/core/types';

describe('scaffold smoke', () => {
  it('supports core speech status union', () => {
    const status: SpeechStatus = 'idle';
    expect(status).toBe('idle');
  });

  it('renders App heading in jsdom', () => {
    render(createElement(App));
    expect(screen.getByRole('heading', { name: 'Voice Teleprompter' })).toBeTruthy();
  });
});
