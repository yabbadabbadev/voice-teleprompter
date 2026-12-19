import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WebSpeechProvider } from '../src/speech/webSpeechProvider';
import type {
  SpeechErrorEvent,
  SpeechStatus,
  TranscriptEvent,
} from '../src/core/types';

function createMockRecognition() {
  return {
    continuous: false,
    interimResults: false,
    lang: '',
    start: vi.fn(),
    stop: vi.fn(),
    abort: vi.fn(),
    onstart: null as (() => void) | null,
    onend: null as (() => void) | null,
    onresult: null as ((event: unknown) => void) | null,
    onerror: null as ((event: { error: string; message?: string }) => void) | null,
  };
}

describe('WebSpeechProvider', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('reports unsupported when browser lacks SpeechRecognition', () => {
    const statuses: SpeechStatus[] = [];
    const errors: Array<SpeechErrorEvent | undefined> = [];
    const provider = new WebSpeechProvider({ recognitionFactory: () => null });
    provider.onStatusChange((s, err) => {
      statuses.push(s);
      errors.push(err);
    });
    provider.start();
    expect(statuses).toContain('unsupported');
    expect(errors[statuses.indexOf('unsupported')]?.code).toBe('unsupported');
  });

  it('reports unsupported via default recognitionFactory when window lacks SpeechRecognition', () => {
    const speechDesc = Object.getOwnPropertyDescriptor(
      window,
      'SpeechRecognition',
    );
    const webkitDesc = Object.getOwnPropertyDescriptor(
      window,
      'webkitSpeechRecognition',
    );
    Object.defineProperty(window, 'SpeechRecognition', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window, 'webkitSpeechRecognition', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    try {
      const statuses: SpeechStatus[] = [];
      const provider = new WebSpeechProvider();
      provider.onStatusChange((s) => statuses.push(s));
      provider.start();
      expect(statuses).toEqual(['unsupported']);
    } finally {
      if (speechDesc) {
        Object.defineProperty(window, 'SpeechRecognition', speechDesc);
      } else {
        delete (window as unknown as Record<string, unknown>).SpeechRecognition;
      }
      if (webkitDesc) {
        Object.defineProperty(window, 'webkitSpeechRecognition', webkitDesc);
      } else {
        delete (window as unknown as Record<string, unknown>)
          .webkitSpeechRecognition;
      }
    }
  });

  it('emits final and interim transcripts from SpeechRecognition results', () => {
    const mock = createMockRecognition();
    const events: TranscriptEvent[] = [];
    const provider = new WebSpeechProvider({ recognitionFactory: () => mock });
    provider.onTranscript((e) => events.push(e));
    provider.start();
    expect(mock.continuous).toBe(true);
    expect(mock.interimResults).toBe(true);
    expect(mock.lang).toBe('es-ES');

    mock.onresult?.({
      results: [
        Object.assign([{ transcript: 'hola mundo' }], { isFinal: true }),
        Object.assign([{ transcript: 'como estas' }], { isFinal: false }),
      ],
    });

    expect(events).toHaveLength(1);
    expect(events[0].finalText).toBe('hola mundo');
    expect(events[0].interimText).toBe('como estas');
    expect(typeof events[0].timestamp).toBe('number');
  });

  it('accumulates finalText across auto-reconnect sessions', () => {
    const instances: ReturnType<typeof createMockRecognition>[] = [];
    const events: TranscriptEvent[] = [];
    const provider = new WebSpeechProvider({
      reconnectDelayMs: 150,
      recognitionFactory: () => {
        const inst = createMockRecognition();
        instances.push(inst);
        return inst;
      },
    });
    provider.onTranscript((e) => events.push(e));

    provider.start();
    instances[0].onstart?.();
    instances[0].onresult?.({
      results: [
        Object.assign([{ transcript: 'hola mundo' }], { isFinal: true }),
      ],
    });

    // Chrome ends session on silence, then reconnects
    instances[0].onend?.();
    vi.advanceTimersByTime(150);
    instances[1].onstart?.();
    instances[1].onresult?.({
      results: [
        Object.assign([{ transcript: ' seguimos grabando' }], { isFinal: true }),
        Object.assign([{ transcript: ' ahora mismo' }], { isFinal: false }),
      ],
    });

    expect(events).toHaveLength(2);
    expect(events[1].finalText).toBe('hola mundo seguimos grabando');
    expect(events[1].interimText).toBe('ahora mismo');
  });

  it('auto-reconnects after unexpected onend while active, but NOT after stop()', () => {
    const instances: ReturnType<typeof createMockRecognition>[] = [];
    const provider = new WebSpeechProvider({
      reconnectDelayMs: 150,
      recognitionFactory: () => {
        const inst = createMockRecognition();
        instances.push(inst);
        return inst;
      },
    });
    const statuses: SpeechStatus[] = [];
    provider.onStatusChange((s) => statuses.push(s));

    provider.start();
    instances[0].onstart?.();
    instances[0].onend?.(); // simulated Chrome silence timeout

    expect(statuses).toContain('reconnecting');
    vi.advanceTimersByTime(150);
    expect(instances).toHaveLength(2);
    expect(instances[1].start).toHaveBeenCalledTimes(1);

    // Explicit stop must NOT trigger reconnect
    provider.stop();
    instances[1].onend?.();
    vi.advanceTimersByTime(1000);
    expect(instances).toHaveLength(2);
    expect(mockStopCalled(instances[1])).toBe(true);
    expect(statuses[statuses.length - 1]).toBe('paused');
  });

  it('uses capped exponential backoff across consecutive failed reconnects and resets on onstart', () => {
    const instances: ReturnType<typeof createMockRecognition>[] = [];
    const provider = new WebSpeechProvider({
      reconnectDelayMs: 150,
      maxReconnectDelayMs: 2000,
      recognitionFactory: () => {
        const inst = createMockRecognition();
        instances.push(inst);
        return inst;
      },
    });

    provider.start();
    instances[0].onstart?.();
    // 1st unexpected end -> 150ms
    instances[0].onend?.();
    vi.advanceTimersByTime(149);
    expect(instances).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(instances).toHaveLength(2);

    // Ends without onstart -> 300ms
    instances[1].onend?.();
    vi.advanceTimersByTime(299);
    expect(instances).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(instances).toHaveLength(3);

    // Ends without onstart -> 600ms
    instances[2].onend?.();
    vi.advanceTimersByTime(599);
    expect(instances).toHaveLength(3);
    vi.advanceTimersByTime(1);
    expect(instances).toHaveLength(4);

    // Ends without onstart -> 1200ms
    instances[3].onend?.();
    vi.advanceTimersByTime(1199);
    expect(instances).toHaveLength(4);
    vi.advanceTimersByTime(1);
    expect(instances).toHaveLength(5);

    // Ends without onstart -> capped at 2000ms (not 2400ms)
    instances[4].onend?.();
    vi.advanceTimersByTime(1999);
    expect(instances).toHaveLength(5);
    vi.advanceTimersByTime(1);
    expect(instances).toHaveLength(6);

    // Successful start resets backoff back to 150ms
    instances[5].onstart?.();
    instances[5].onend?.();
    vi.advanceTimersByTime(150);
    expect(instances).toHaveLength(7);
  });

  it('stops reconnecting on fatal errors (not-allowed, service-not-allowed, audio-capture)', () => {
    for (const fatalCode of [
      'not-allowed',
      'service-not-allowed',
      'audio-capture',
    ] as const) {
      const mock = createMockRecognition();
      const statuses: SpeechStatus[] = [];
      const errors: Array<SpeechErrorEvent | undefined> = [];
      const provider = new WebSpeechProvider({
        reconnectDelayMs: 150,
        recognitionFactory: () => mock,
      });
      provider.onStatusChange((s, err) => {
        statuses.push(s);
        errors.push(err);
      });

      provider.start();
      mock.onerror?.({ error: fatalCode, message: `${fatalCode} failure` });
      mock.onend?.();
      vi.advanceTimersByTime(1000);

      expect(mock.start).toHaveBeenCalledTimes(1);
      expect(statuses[statuses.length - 1]).toBe('error');
      expect(errors[errors.length - 1]).toEqual({
        code: fatalCode,
        message: `${fatalCode} failure`,
      });
    }
  });

  it('continues auto-reconnecting after non-fatal no-speech error', () => {
    const instances: ReturnType<typeof createMockRecognition>[] = [];
    const statuses: SpeechStatus[] = [];
    const provider = new WebSpeechProvider({
      reconnectDelayMs: 150,
      recognitionFactory: () => {
        const inst = createMockRecognition();
        instances.push(inst);
        return inst;
      },
    });
    provider.onStatusChange((s) => statuses.push(s));

    provider.start();
    instances[0].onstart?.();
    instances[0].onerror?.({ error: 'no-speech' });
    instances[0].onend?.();

    expect(statuses).not.toContain('error');
    expect(statuses).toContain('reconnecting');
    vi.advanceTimersByTime(150);
    expect(instances).toHaveLength(2);
  });

  it('updates language via setLang for current and next session', () => {
    const instances: ReturnType<typeof createMockRecognition>[] = [];
    const provider = new WebSpeechProvider({
      lang: 'es-ES',
      reconnectDelayMs: 150,
      recognitionFactory: () => {
        const inst = createMockRecognition();
        instances.push(inst);
        return inst;
      },
    });

    provider.start();
    expect(instances[0].lang).toBe('es-ES');

    provider.setLang('es-419');
    expect(instances[0].lang).toBe('es-419');

    instances[0].onend?.();
    vi.advanceTimersByTime(150);
    expect(instances[1].lang).toBe('es-419');
  });

  it('supports unsubscribing transcript and status listeners', () => {
    const mock = createMockRecognition();
    const events: TranscriptEvent[] = [];
    const statuses: SpeechStatus[] = [];
    const provider = new WebSpeechProvider({ recognitionFactory: () => mock });

    const unsubTranscript = provider.onTranscript((e) => events.push(e));
    const unsubStatus = provider.onStatusChange((s) => statuses.push(s));

    provider.start();
    mock.onstart?.();
    unsubTranscript();
    unsubStatus();

    mock.onresult?.({
      results: [Object.assign([{ transcript: 'despues' }], { isFinal: true })],
    });
    provider.stop();

    expect(events).toHaveLength(0);
    expect(statuses).toEqual(['listening']);
  });

  it('ignores stale onend from an old instance after fatal error and restart', () => {
    const instances: ReturnType<typeof createMockRecognition>[] = [];
    const statuses: SpeechStatus[] = [];
    const provider = new WebSpeechProvider({
      reconnectDelayMs: 150,
      recognitionFactory: () => {
        const inst = createMockRecognition();
        instances.push(inst);
        return inst;
      },
    });
    provider.onStatusChange((s) => statuses.push(s));

    provider.start();
    instances[0].onstart?.();
    const staleOnEnd = instances[0].onend;

    // Fatal error occurs, then user restarts before old instance's onend arrives
    instances[0].onerror?.({ error: 'not-allowed' });
    provider.start();
    expect(instances).toHaveLength(2);
    instances[1].onstart?.();

    // Late onend from instances[0] (either via property or captured event callback)
    instances[0].onend?.();
    staleOnEnd?.();
    vi.advanceTimersByTime(1000);

    expect(instances).toHaveLength(2);
    expect(statuses).not.toContain('reconnecting');
    expect(statuses[statuses.length - 1]).toBe('listening');
  });

  it('clamps maxReconnectDelayMs to at least reconnectDelayMs for monotonic backoff', () => {
    const instances: ReturnType<typeof createMockRecognition>[] = [];
    const provider = new WebSpeechProvider({
      reconnectDelayMs: 500,
      maxReconnectDelayMs: 100,
      recognitionFactory: () => {
        const inst = createMockRecognition();
        instances.push(inst);
        return inst;
      },
    });

    provider.start();
    instances[0].onstart?.();
    instances[0].onend?.();

    vi.advanceTimersByTime(499);
    expect(instances).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(instances).toHaveLength(2);

    instances[1].onend?.();
    vi.advanceTimersByTime(499);
    expect(instances).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(instances).toHaveLength(3);
  });
});

function mockStopCalled(mock: ReturnType<typeof createMockRecognition>): boolean {
  return mock.stop.mock.calls.length > 0;
}
