import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { App } from '../src/App';
import type {
  SpeechErrorEvent,
  SpeechProvider,
  SpeechStatus,
  TranscriptEvent,
} from '../src/core/types';

function createFakeProvider() {
  let transcriptCb: ((e: TranscriptEvent) => void) | null = null;
  let statusCb: ((s: SpeechStatus, err?: SpeechErrorEvent) => void) | null = null;
  let running = false;
  let lang = 'es-ES';
  const provider: SpeechProvider = {
    start: () => {
      running = true;
      statusCb?.('listening');
    },
    stop: () => {
      running = false;
      statusCb?.('paused');
    },
    setLang: (nextLang: string) => {
      lang = nextLang;
    },
    onTranscript: (cb) => {
      transcriptCb = cb;
      return () => {
        transcriptCb = null;
      };
    },
    onStatusChange: (cb) => {
      statusCb = cb;
      return () => {
        statusCb = null;
      };
    },
  };
  return {
    provider,
    emitTranscript: (finalText: string, interimText = '') => {
      act(() => {
        transcriptCb?.({ finalText, interimText, timestamp: Date.now() });
      });
    },
    emitStatus: (status: SpeechStatus, error?: SpeechErrorEvent) => {
      act(() => {
        statusCb?.(status, error);
      });
    },
    isRunning: () => running,
    getLang: () => lang,
  };
}

describe('Voice Teleprompter end-to-end flow', () => {
  beforeEach(() => localStorage.clear());

  it('prevents starting with empty script and enters prompter with valid text', () => {
    const fake = createFakeProvider();
    render(<App speechProvider={fake.provider} />);
    const textarea = screen.getByLabelText('Guion');
    fireEvent.change(textarea, { target: { value: '   ' } });
    expect(screen.getByRole('button', { name: /iniciar prompter/i })).toBeDisabled();

    fireEvent.change(textarea, {
      target: { value: 'Primera frase gancho aquí.\n\nSegunda frase gancho ahora.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /iniciar prompter/i }));
    expect(screen.getByTestId('prompter-canvas')).toBeInTheDocument();
  });

  it('tracks voice transcripts, restarts current block with R, toggles mirror with M and debug with D', () => {
    const fake = createFakeProvider();
    render(<App speechProvider={fake.provider} />);
    const textarea = screen.getByLabelText('Guion');
    fireEvent.change(textarea, {
      target: { value: 'Primera frase gancho aquí.\n\nSegunda frase gancho ahora.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /iniciar prompter/i }));

    fake.emitTranscript('', 'segunda frase gancho');
    expect(screen.getByTestId('word-6')).toHaveAttribute('data-state', 'active');

    // Restart current block (block 1 starts at word index 4)
    fireEvent.keyDown(window, { key: 'r' });
    expect(screen.getByTestId('word-4')).toHaveAttribute('data-state', 'active');

    // Mirror mode
    fireEvent.keyDown(window, { key: 'm' });
    expect(screen.getByTestId('prompter-canvas')).toHaveAttribute('data-mirror', 'true');

    // Debug drawer
    fireEvent.keyDown(window, { key: 'd' });
    expect(screen.getByTestId('debug-drawer')).toBeInTheDocument();

    // Pause/resume with Space
    expect(fake.isRunning()).toBe(true);
    fireEvent.keyDown(window, { key: ' ' });
    expect(fake.isRunning()).toBe(false);
    fireEvent.keyDown(window, { key: ' ' });
    expect(fake.isRunning()).toBe(true);
  });

  it('re-anchors cursor when clicking a word and shows fallback notice when STT is unsupported', () => {
    const fake = createFakeProvider();
    render(<App speechProvider={fake.provider} />);
    const textarea = screen.getByLabelText('Guion');
    fireEvent.change(textarea, { target: { value: 'Uno dos tres cuatro cinco.' } });
    fireEvent.click(screen.getByRole('button', { name: /iniciar prompter/i }));

    fireEvent.click(screen.getByTestId('word-3'));
    expect(screen.getByTestId('word-3')).toHaveAttribute('data-state', 'active');

    // Manual ArrowDown yields smooth scroll and re-anchors forward without snapping back
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(screen.getByTestId('word-3')).not.toHaveAttribute('data-state', 'active');

    fake.emitStatus('unsupported');
    expect(screen.getByRole('status')).toHaveTextContent(/no soportado|manual/i);
  });

  it('toggles constant-speed auto-scroll with S, adjusts font size with +/-, and exits with Esc', () => {
    const fake = createFakeProvider();
    render(<App speechProvider={fake.provider} />);
    const textarea = screen.getByLabelText('Guion');
    fireEvent.change(textarea, { target: { value: 'Uno dos tres cuatro cinco seis.' } });
    fireEvent.click(screen.getByRole('button', { name: /iniciar prompter/i }));

    expect(fake.isRunning()).toBe(true);

    // Toggle constant-speed auto-scroll pauses voice tracking
    fireEvent.keyDown(window, { key: 's' });
    expect(fake.isRunning()).toBe(false);
    expect(screen.getByRole('button', { name: /auto-scroll/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Turning auto-scroll off does not crash and allows manual resume
    fireEvent.keyDown(window, { key: 's' });
    expect(screen.getByRole('button', { name: /auto-scroll/i })).toHaveAttribute(
      'aria-pressed',
      'false'
    );

    // Adjust font size via + and -
    fireEvent.keyDown(window, { key: '+' });
    const savedAfterPlus = JSON.parse(
      localStorage.getItem('voice-teleprompter:settings') || '{}'
    );
    expect(savedAfterPlus.fontSizePx).toBe(48);

    fireEvent.keyDown(window, { key: '-' });
    const savedAfterMinus = JSON.parse(
      localStorage.getItem('voice-teleprompter:settings') || '{}'
    );
    expect(savedAfterMinus.fontSizePx).toBe(44);

    // Shortcuts popover toggle
    fireEvent.click(screen.getByRole('button', { name: /atajos/i }));
    expect(screen.getByRole('dialog', { name: /atajos de teclado/i })).toBeInTheDocument();

    // Esc stops STT and returns to editor
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(fake.isRunning()).toBe(false);
    expect(screen.getByLabelText('Guion')).toBeInTheDocument();
  });

  it('ignores keyboard shortcuts when an input control is focused', () => {
    const fake = createFakeProvider();
    render(<App speechProvider={fake.provider} />);
    const textarea = screen.getByLabelText('Guion');
    fireEvent.change(textarea, { target: { value: 'Uno dos tres cuatro cinco.' } });
    fireEvent.click(screen.getByRole('button', { name: /iniciar prompter/i }));

    const widthSlider = screen.getByLabelText(/ancho de columna/i);
    widthSlider.focus();
    fireEvent.keyDown(widthSlider, { key: 'm', bubbles: true });
    expect(screen.getByTestId('prompter-canvas')).toHaveAttribute('data-mirror', 'false');
  });
});
