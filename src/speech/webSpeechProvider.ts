import type {
  SpeechErrorEvent,
  SpeechProvider,
  SpeechStatus,
  TranscriptEvent,
} from '../core/types';

/**
 * Minimal subset of Web Speech API's SpeechRecognition interface needed by WebSpeechProvider.
 */
export interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onresult: ((event: any) => void) | null;
  onerror: ((event: { error: string; message?: string }) => void) | null;
}

/**
 * Configuration options for WebSpeechProvider.
 */
export interface WebSpeechProviderOptions {
  lang?: string;
  reconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  recognitionFactory?: () => SpeechRecognitionLike | null;
}

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  length?: number;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultEventLike {
  results?: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechWindow {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

const DEFAULT_LANG = 'es-ES';
const DEFAULT_RECONNECT_DELAY_MS = 150;
const DEFAULT_MAX_RECONNECT_DELAY_MS = 2000;

const FATAL_SPEECH_ERRORS = new Set([
  'not-allowed',
  'service-not-allowed',
  'audio-capture',
]);

const SILENT_TRANSIENT_ERRORS = new Set(['no-speech', 'aborted']);

function defaultRecognitionFactory(): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const speechWindow = window as unknown as SpeechWindow;
  const RecognitionCtor =
    speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
  if (typeof RecognitionCtor !== 'function') {
    return null;
  }
  return new RecognitionCtor();
}

function joinTranscriptParts(parts: readonly string[]): string {
  return parts
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(' ');
}

function extractSessionTranscripts(event: unknown): {
  sessionFinalText: string;
  interimText: string;
  hasResults: boolean;
} {
  const results = (event as SpeechRecognitionResultEventLike | null)?.results;
  if (!results || results.length === 0) {
    return { sessionFinalText: '', interimText: '', hasResults: false };
  }

  const finalParts: string[] = [];
  const interimParts: string[] = [];

  for (let i = 0; i < results.length; i += 1) {
    const result = results[i];
    const transcript = result?.[0]?.transcript;
    if (typeof transcript !== 'string') {
      continue;
    }
    if (result.isFinal) {
      finalParts.push(transcript);
    } else {
      interimParts.push(transcript);
    }
  }

  return {
    sessionFinalText: joinTranscriptParts(finalParts),
    interimText: joinTranscriptParts(interimParts),
    hasResults: true,
  };
}

/**
 * Browser Web Speech API SpeechProvider with transparent auto-reconnect and backoff.
 */
export class WebSpeechProvider implements SpeechProvider {
  private lang: string;
  private readonly reconnectDelayMs: number;
  private readonly maxReconnectDelayMs: number;
  private readonly recognitionFactory: () => SpeechRecognitionLike | null;

  private readonly transcriptListeners = new Set<(e: TranscriptEvent) => void>();
  private readonly statusListeners = new Set<
    (s: SpeechStatus, error?: SpeechErrorEvent) => void
  >();

  private recognition: SpeechRecognitionLike | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private isActive = false;
  private status: SpeechStatus = 'idle';
  private nextReconnectDelayMs: number;
  private committedFinalText = '';
  private sessionFinalText = '';

  constructor(options: WebSpeechProviderOptions = {}) {
    this.lang = options.lang ?? DEFAULT_LANG;
    this.reconnectDelayMs =
      options.reconnectDelayMs ?? DEFAULT_RECONNECT_DELAY_MS;
    this.maxReconnectDelayMs = Math.max(
      this.reconnectDelayMs,
      options.maxReconnectDelayMs ?? DEFAULT_MAX_RECONNECT_DELAY_MS
    );
    this.recognitionFactory =
      options.recognitionFactory ?? defaultRecognitionFactory;
    this.nextReconnectDelayMs = this.reconnectDelayMs;
  }

  start(): void {
    if (this.isActive) {
      return;
    }

    this.clearReconnectTimer();
    this.isActive = true;
    this.nextReconnectDelayMs = this.reconnectDelayMs;
    this.committedFinalText = '';
    this.sessionFinalText = '';

    this.startSession();
  }

  stop(): void {
    if (!this.isActive && this.status !== 'reconnecting') {
      return;
    }

    this.isActive = false;
    this.clearReconnectTimer();
    this.commitSessionFinal();

    const current = this.recognition;
    this.recognition = null;
    if (current) {
      this.detachHandlers(current);
      try {
        current.stop();
      } catch {
        // Ignore stop errors if recognition was already ended or unstarted.
      }
    }

    this.setStatus('paused');
  }

  setLang(lang: string): void {
    this.lang = lang;
    if (this.recognition) {
      this.recognition.lang = lang;
    }
  }

  onTranscript(cb: (e: TranscriptEvent) => void): () => void {
    this.transcriptListeners.add(cb);
    return () => {
      this.transcriptListeners.delete(cb);
    };
  }

  onStatusChange(
    cb: (s: SpeechStatus, error?: SpeechErrorEvent) => void
  ): () => void {
    this.statusListeners.add(cb);
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  private startSession(): void {
    if (!this.isActive) {
      return;
    }

    if (this.recognition) {
      this.detachHandlers(this.recognition);
      this.recognition = null;
    }

    const recognition = this.recognitionFactory();
    if (!recognition) {
      this.isActive = false;
      this.setStatus('unsupported', {
        code: 'unsupported',
        message: 'SpeechRecognition API is not supported in this browser.',
      });
      return;
    }

    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = this.lang;

    recognition.onstart = () => {
      if (!this.isActive || this.recognition !== recognition) {
        return;
      }
      this.nextReconnectDelayMs = this.reconnectDelayMs;
      this.setStatus('listening');
    };

    recognition.onresult = (event: unknown) => {
      if (!this.isActive || this.recognition !== recognition) {
        return;
      }

      const { sessionFinalText, interimText, hasResults } =
        extractSessionTranscripts(event);
      if (!hasResults) {
        return;
      }

      this.sessionFinalText = sessionFinalText;
      const combinedFinalText = joinTranscriptParts([
        this.committedFinalText,
        this.sessionFinalText,
      ]);

      this.emitTranscript({
        finalText: combinedFinalText,
        interimText,
        timestamp: Date.now(),
      });
    };

    recognition.onerror = (event: { error: string; message?: string }) => {
      if (!this.isActive || this.recognition !== recognition) {
        return;
      }

      const code = event?.error || 'unknown';
      const message = event?.message || code;

      if (FATAL_SPEECH_ERRORS.has(code)) {
        this.isActive = false;
        this.clearReconnectTimer();
        this.detachHandlers(recognition);
        this.recognition = null;
        this.setStatus('error', { code, message });
        return;
      }

      if (!SILENT_TRANSIENT_ERRORS.has(code)) {
        this.setStatus('error', { code, message });
      }
    };

    recognition.onend = () => {
      if (this.recognition !== recognition) {
        return;
      }

      this.detachHandlers(recognition);
      this.recognition = null;
      this.commitSessionFinal();

      if (!this.isActive) {
        return;
      }

      this.scheduleReconnect();
    };

    this.recognition = recognition;

    try {
      recognition.start();
    } catch (error) {
      this.detachHandlers(recognition);
      this.recognition = null;

      const errName = error instanceof Error ? error.name : 'start-failed';
      const errMessage =
        error instanceof Error ? error.message : 'Failed to start recognition';

      if (
        errName === 'NotAllowedError' ||
        errName === 'ServiceNotAllowedError' ||
        errName === 'AudioCaptureError'
      ) {
        this.isActive = false;
        this.setStatus('error', { code: errName, message: errMessage });
        return;
      }

      if (this.isActive) {
        this.scheduleReconnect();
      }
    }
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    const delay = this.nextReconnectDelayMs;
    this.nextReconnectDelayMs = Math.min(
      this.nextReconnectDelayMs * 2,
      this.maxReconnectDelayMs
    );
    this.setStatus('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.isActive) {
        this.startSession();
      }
    }, delay);
  }

  private commitSessionFinal(): void {
    if (this.sessionFinalText.length === 0) {
      return;
    }
    this.committedFinalText = joinTranscriptParts([
      this.committedFinalText,
      this.sessionFinalText,
    ]);
    this.sessionFinalText = '';
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private detachHandlers(recognition: SpeechRecognitionLike): void {
    recognition.onstart = null;
    recognition.onend = null;
    recognition.onresult = null;
    recognition.onerror = null;
  }

  private emitTranscript(event: TranscriptEvent): void {
    for (const listener of [...this.transcriptListeners]) {
      listener(event);
    }
  }

  private setStatus(status: SpeechStatus, error?: SpeechErrorEvent): void {
    this.status = status;
    for (const listener of [...this.statusListeners]) {
      listener(status, error);
    }
  }
}
