import { useCallback, useEffect, useRef, useState } from 'react';
import { AlignmentEngine } from '../core/alignmentEngine';
import type {
  AlignmentResult,
  ParsedScript,
  PrompterSettings,
  SpeechErrorEvent,
  SpeechProvider,
  SpeechStatus,
  TranscriptEvent,
} from '../core/types';
import { WebSpeechProvider } from '../speech/webSpeechProvider';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { DebugDrawer } from './DebugDrawer';
import { PrompterHud } from './PrompterHud';

export interface PrompterViewProps {
  script: ParsedScript;
  settings: PrompterSettings;
  onUpdateSettings: (patch: Partial<PrompterSettings>) => void;
  onExit: () => void;
  speechProvider?: SpeechProvider;
  shortcutsOpen: boolean;
  onOpenShortcuts: () => void;
}

const MIN_FONT_SIZE_PX = 20;
const MAX_FONT_SIZE_PX = 96;
const SMOOTH_SCROLL_FACTOR = 0.12;
const MANUAL_SCROLL_PAUSE_MS = 400;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName;
  return (
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    target.isContentEditable
  );
}

/**
 * Full-screen high-contrast Spanish teleprompter view with smooth rAF scroll,
 * manual re-anchoring, constant-speed fallback, HUD, and Debug drawer.
 */
export function PrompterView({
  script,
  settings,
  onUpdateSettings,
  onExit,
  speechProvider,
  shortcutsOpen,
  onOpenShortcuts,
}: PrompterViewProps) {
  const [cursorWordIndex, setCursorWordIndex] = useState(0);
  const [activeWordIndex, setActiveWordIndex] = useState(0);
  const [recognizedFlash, setRecognizedFlash] = useState<{
    wordIndex: number;
    phase: 'a' | 'b';
  } | null>(null);
  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [autoScrollActive, setAutoScrollActive] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  const [lastTranscript, setLastTranscript] = useState<{
    finalText: string;
    interimText: string;
  }>({ finalText: '', interimText: '' });
  const [lastAlignment, setLastAlignment] = useState<AlignmentResult | null>(null);
  const isOnline = useOnlineStatus();

  const [prevScript, setPrevScript] = useState(script);
  if (prevScript !== script) {
    setPrevScript(script);
    setCursorWordIndex(0);
    setActiveWordIndex(0);
    setRecognizedFlash(null);
    setLastAlignment(null);
  }

  const [defaultProvider] = useState<SpeechProvider>(
    () => speechProvider ?? new WebSpeechProvider({ lang: settings.lang })
  );
  const provider = speechProvider ?? defaultProvider;

  const engineRef = useRef<AlignmentEngine | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const wordElementsRef = useRef<Map<number, HTMLSpanElement>>(new Map());

  const getEngine = useCallback((): AlignmentEngine => {
    if (!engineRef.current) {
      engineRef.current = new AlignmentEngine(script);
    }
    return engineRef.current;
  }, [script]);

  const cursorRef = useRef(0);
  const activeWordRef = useRef(0);
  const statusRef = useRef<SpeechStatus>('idle');
  const autoScrollRef = useRef(false);
  const settingsRef = useRef(settings);
  const manualPauseUntilRef = useRef(0);
  const wheelRafRef = useRef<number | null>(null);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    autoScrollRef.current = autoScrollActive;
  }, [autoScrollActive]);

  // Reset engine when script changes.
  useEffect(() => {
    engineRef.current = new AlignmentEngine(script);
    cursorRef.current = 0;
    activeWordRef.current = 0;
  }, [script]);

  // Keep speech provider locale in sync with settings.
  useEffect(() => {
    provider.setLang(settings.lang);
  }, [provider, settings.lang]);

  const setCursorAndSync = useCallback(
    (wordIndex: number) => {
      const engine = getEngine();
      engine.setCursor(wordIndex);
      const synced = engine.getCursor();
      cursorRef.current = synced;
      activeWordRef.current = synced;
      setCursorWordIndex(synced);
      setActiveWordIndex(synced);
      setRecognizedFlash(null);
    },
    [getEngine]
  );

  const snapScrollToWord = useCallback((wordIndex: number) => {
    const container = scrollContainerRef.current;
    const wordEl = wordElementsRef.current.get(wordIndex);
    if (!container || !wordEl) {
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const wordRect = wordEl.getBoundingClientRect();
    const hasLayout =
      containerRect.height > 0 && (wordRect.height > 0 || wordRect.width > 0);
    if (!hasLayout) {
      return;
    }
    const readingZoneOffset =
      (containerRect.height * settingsRef.current.readingZonePercent) / 100;
    const wordTopInScroll = wordRect.top - containerRect.top + container.scrollTop;
    container.scrollTop = Math.max(0, wordTopInScroll - readingZoneOffset);
  }, []);

  // Subscribe to speech provider and start listening on mount.
  useEffect(() => {
    const offTranscript = provider.onTranscript((event: TranscriptEvent) => {
      setLastTranscript({
        finalText: event.finalText,
        interimText: event.interimText,
      });

      if (autoScrollRef.current) {
        return;
      }

      const result = getEngine().processTranscript(event);
      setLastAlignment(result);

      if (result.advanced) {
        const nextActive = result.cursorWordIndex + 1;
        cursorRef.current = result.cursorWordIndex;
        activeWordRef.current = nextActive;
        setCursorWordIndex(result.cursorWordIndex);
        setActiveWordIndex(nextActive);
        setRecognizedFlash((prev) => ({
          wordIndex: result.cursorWordIndex,
          phase: prev?.phase === 'a' ? 'b' : 'a',
        }));
      }
    });

    const offStatus = provider.onStatusChange(
      (nextStatus: SpeechStatus, error?: SpeechErrorEvent) => {
        statusRef.current = nextStatus;
        setStatus(nextStatus);
        if (nextStatus === 'error' || nextStatus === 'unsupported') {
          setErrorMessage(error?.message ?? null);
        } else if (nextStatus === 'listening') {
          setErrorMessage(null);
        }
      }
    );

    provider.start();

    return () => {
      offTranscript();
      offStatus();
      provider.stop();
    };
  }, [getEngine, provider]);

  const findNearestWordToReadingZone = useCallback((): number | null => {
    const container = scrollContainerRef.current;
    if (!container || script.tokens.length === 0) {
      return null;
    }

    const containerRect = container.getBoundingClientRect();
    if (containerRect.height <= 0 && container.clientHeight <= 0) {
      return null;
    }

    const viewportHeight =
      containerRect.height > 0 ? containerRect.height : container.clientHeight;
    const readingZoneY =
      containerRect.top + (viewportHeight * settingsRef.current.readingZonePercent) / 100;

    let nearestIndex: number | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    let hasNonZeroRect = false;

    for (const [index, element] of wordElementsRef.current.entries()) {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0 || rect.top !== 0) {
        hasNonZeroRect = true;
      }
      const centerY = rect.top + rect.height / 2;
      const dist = Math.abs(centerY - readingZoneY);
      if (dist < nearestDistance) {
        nearestDistance = dist;
        nearestIndex = index;
      }
    }

    return hasNonZeroRect ? nearestIndex : null;
  }, [script.tokens.length]);

  // Smooth rAF scroll loop (voice-following interpolation + constant-speed fallback).
  useEffect(() => {
    let rafId = 0;
    let lastFrameTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(Math.max((now - lastFrameTime) / 1000, 0), 0.1);
      lastFrameTime = now;

      const container = scrollContainerRef.current;
      if (container) {
        if (autoScrollRef.current) {
          container.scrollTop += settingsRef.current.autoScrollPxPerSec * dt;
          const nearest = findNearestWordToReadingZone();
          if (nearest !== null && nearest !== cursorRef.current) {
            setCursorAndSync(nearest);
          }
        } else if (
          now >= manualPauseUntilRef.current &&
          script.tokens.length > 0
        ) {
          const scrollTargetIndex = Math.min(
            activeWordRef.current,
            script.tokens.length - 1
          );
          const activeEl = wordElementsRef.current.get(scrollTargetIndex);
          if (activeEl) {
            const containerRect = container.getBoundingClientRect();
            const wordRect = activeEl.getBoundingClientRect();
            const hasLayout =
              containerRect.height > 0 && (wordRect.height > 0 || wordRect.width > 0);
            if (hasLayout) {
              const readingZoneOffset =
                (containerRect.height * settingsRef.current.readingZonePercent) / 100;
              const wordTopInScroll =
                wordRect.top - containerRect.top + container.scrollTop;
              const targetScrollTop = Math.max(0, wordTopInScroll - readingZoneOffset);
              const diff = targetScrollTop - container.scrollTop;
              if (Math.abs(diff) > 0.5) {
                container.scrollTop += diff * SMOOTH_SCROLL_FACTOR;
              }
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (wheelRafRef.current !== null) {
        window.cancelAnimationFrame(wheelRafRef.current);
        wheelRafRef.current = null;
      }
    };
  }, [findNearestWordToReadingZone, script.tokens.length, setCursorAndSync]);

  const handleToggleListening = useCallback(() => {
    const active =
      statusRef.current === 'listening' || statusRef.current === 'reconnecting';
    if (active) {
      provider.stop();
    } else {
      autoScrollRef.current = false;
      setAutoScrollActive(false);
      provider.start();
    }
  }, [provider]);

  const handleToggleAutoScroll = useCallback(() => {
    const next = !autoScrollRef.current;
    autoScrollRef.current = next;
    setAutoScrollActive(next);
    if (next) {
      setRecognizedFlash(null);
      provider.stop();
    }
  }, [provider]);

  const handleRestartBlock = useCallback(() => {
    const restartedIndex = getEngine().restartCurrentBlock();
    cursorRef.current = restartedIndex;
    activeWordRef.current = restartedIndex;
    setCursorWordIndex(restartedIndex);
    setActiveWordIndex(restartedIndex);
    setRecognizedFlash(null);
    if (autoScrollRef.current) {
      snapScrollToWord(restartedIndex);
    }
  }, [getEngine, snapScrollToWord]);

  const handleWordClick = useCallback(
    (wordIndex: number) => {
      setCursorAndSync(wordIndex);
      if (autoScrollRef.current) {
        snapScrollToWord(wordIndex);
      }
    },
    [setCursorAndSync, snapScrollToWord]
  );

  const handleAdjustFontSize = useCallback(
    (delta: number) => {
      const nextSize = Math.max(
        MIN_FONT_SIZE_PX,
        Math.min(MAX_FONT_SIZE_PX, settingsRef.current.fontSizePx + delta)
      );
      if (nextSize !== settingsRef.current.fontSizePx) {
        onUpdateSettings({ fontSizePx: nextSize });
      }
    },
    [onUpdateSettings]
  );

  const handleToggleMirror = useCallback(() => {
    onUpdateSettings({ mirror: !settingsRef.current.mirror });
  }, [onUpdateSettings]);

  const handleToggleDebug = useCallback(() => {
    setDebugOpen((prev) => !prev);
  }, []);

  const handleExit = useCallback(() => {
    provider.stop();
    onExit();
  }, [onExit, provider]);

  const handleManualArrowScroll = useCallback(
    (direction: 1 | -1) => {
      manualPauseUntilRef.current = performance.now() + MANUAL_SCROLL_PAUSE_MS;

      const container = scrollContainerRef.current;
      if (container) {
        const stepPx = Math.round(
          settingsRef.current.fontSizePx * settingsRef.current.lineHeight * 1.5
        );
        container.scrollTop = Math.max(0, container.scrollTop + direction * stepPx);
      }

      const nearest = findNearestWordToReadingZone();
      if (nearest !== null && nearest !== cursorRef.current) {
        setCursorAndSync(nearest);
        return;
      }

      if (script.tokens.length > 0) {
        const stepped = Math.max(
          0,
          Math.min(script.tokens.length - 1, cursorRef.current + direction)
        );
        setCursorAndSync(stepped);
      }
    },
    [findNearestWordToReadingZone, script.tokens.length, setCursorAndSync]
  );

  const handleWheel = useCallback(() => {
    manualPauseUntilRef.current = performance.now() + MANUAL_SCROLL_PAUSE_MS;
    if (wheelRafRef.current !== null) {
      window.cancelAnimationFrame(wheelRafRef.current);
    }
    wheelRafRef.current = window.requestAnimationFrame(() => {
      wheelRafRef.current = null;
      const nearest = findNearestWordToReadingZone();
      if (nearest !== null && nearest !== cursorRef.current) {
        setCursorAndSync(nearest);
      }
    });
  }, [findNearestWordToReadingZone, setCursorAndSync]);

  // Global keyboard shortcuts while in PrompterView.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (shortcutsOpen) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (isEditableTarget(event.target)) {
        return;
      }

      switch (event.key) {
        case ' ':
          event.preventDefault();
          handleToggleListening();
          break;
        case 'r':
        case 'R':
          event.preventDefault();
          handleRestartBlock();
          break;
        case 'm':
        case 'M':
          event.preventDefault();
          handleToggleMirror();
          break;
        case 'd':
        case 'D':
          event.preventDefault();
          handleToggleDebug();
          break;
        case 's':
        case 'S':
          event.preventDefault();
          handleToggleAutoScroll();
          break;
        case '+':
        case '=':
          event.preventDefault();
          handleAdjustFontSize(4);
          break;
        case '-':
        case '_':
          event.preventDefault();
          handleAdjustFontSize(-4);
          break;
        case 'ArrowDown':
          event.preventDefault();
          handleManualArrowScroll(1);
          break;
        case 'ArrowUp':
          event.preventDefault();
          handleManualArrowScroll(-1);
          break;
        case 'Escape':
          event.preventDefault();
          handleExit();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleAdjustFontSize,
    handleExit,
    handleManualArrowScroll,
    handleRestartBlock,
    handleToggleAutoScroll,
    handleToggleDebug,
    handleToggleListening,
    handleToggleMirror,
    shortcutsOpen,
  ]);

  const currentBlockIndex =
    script.tokens.length > 0 && cursorWordIndex < script.tokens.length
      ? script.tokens[cursorWordIndex].blockIndex
      : 0;

  const fallbackNotice =
    status === 'unsupported'
      ? 'Reconocimiento de voz no soportado en este navegador. Usa scroll manual (↑/↓) o auto-scroll constante (S).'
      : status === 'error'
        ? `Reconocimiento de voz en pausa por error${errorMessage ? ` (${errorMessage})` : ''}. Usa scroll manual (↑/↓) o auto-scroll constante (S).`
        : null;

  return (
    <section
      className="prompter-canvas"
      data-testid="prompter-canvas"
      data-mirror={settings.mirror ? 'true' : 'false'}
    >
      <h1 className="visually-hidden">Prompter</h1>

      <PrompterHud
        status={status}
        autoScrollActive={autoScrollActive}
        settings={settings}
        debugOpen={debugOpen}
        shortcutsOpen={shortcutsOpen}
        onToggleListening={handleToggleListening}
        onToggleAutoScroll={handleToggleAutoScroll}
        onAdjustFontSize={handleAdjustFontSize}
        onUpdateSettings={onUpdateSettings}
        onToggleMirror={handleToggleMirror}
        onToggleDebug={handleToggleDebug}
        onOpenShortcuts={onOpenShortcuts}
        onExit={handleExit}
      />

      {(!isOnline || fallbackNotice) && (
        <div className="prompter-notices">
          {!isOnline && (
            <div className="offline-notice" role="status" aria-live="polite">
              <span className="offline-notice-dot" aria-hidden="true" />
              <span>
                Sin conexión: la edición y el auto-scroll siguen funcionando; el reconocimiento de voz requiere red.
              </span>
            </div>
          )}
          {fallbackNotice && (
            <div className="prompter-notice" role="status" aria-live="polite">
              {fallbackNotice}
            </div>
          )}
        </div>
      )}

      <div
        className="prompter-reading-zone"
        style={{ top: `${settings.readingZonePercent}%` }}
        aria-hidden="true"
      >
        <span className="prompter-reading-marker">▶</span>
      </div>

      <div
        ref={scrollContainerRef}
        className="prompter-scroll"
        onWheel={handleWheel}
      >
        <div
          className="prompter-content"
          style={{
            maxWidth: `${settings.columnWidthPx}px`,
            fontSize: `${settings.fontSizePx}px`,
            lineHeight: settings.lineHeight,
            paddingTop: `${settings.readingZonePercent}dvh`,
          }}
        >
          {script.blocks.map((block) => {
            const blockTokens = script.tokens.slice(
              block.startWordIndex,
              block.endWordIndex + 1
            );
            return (
              <p
                key={block.index}
                className="prompter-block"
                data-block-index={block.index}
              >
                {blockTokens.map((token, idx) => {
                  const state =
                    token.index < activeWordIndex
                      ? 'read'
                      : token.index === activeWordIndex
                        ? 'active'
                        : 'upcoming';
                  const isRecentlyRecognized =
                    recognizedFlash?.wordIndex === token.index;

                  return (
                    <span key={token.index}>
                      <span
                        ref={(el) => {
                          if (el) {
                            wordElementsRef.current.set(token.index, el);
                          } else {
                            wordElementsRef.current.delete(token.index);
                          }
                        }}
                        data-testid={`word-${token.index}`}
                        data-state={state}
                        data-recognized-recent={
                          isRecentlyRecognized ? 'true' : undefined
                        }
                        data-flash-phase={
                          isRecentlyRecognized
                            ? recognizedFlash.phase
                            : undefined
                        }
                        className="prompter-word"
                        onClick={() => handleWordClick(token.index)}
                      >
                        {token.raw}
                      </span>
                      {idx < blockTokens.length - 1 ? ' ' : ''}
                    </span>
                  );
                })}
              </p>
            );
          })}
        </div>
      </div>

      {debugOpen && (
        <DebugDrawer
          status={status}
          errorMessage={errorMessage}
          finalText={lastTranscript.finalText}
          interimText={lastTranscript.interimText}
          lastAlignment={lastAlignment}
          cursorWordIndex={cursorWordIndex}
          blockIndex={currentBlockIndex}
          totalWords={script.tokens.length}
          totalBlocks={script.blocks.length}
        />
      )}
    </section>
  );
}
