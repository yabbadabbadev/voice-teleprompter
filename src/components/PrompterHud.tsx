import { useId, useState } from 'react';
import type { PrompterSettings, SpeechStatus } from '../core/types';

export interface PrompterHudProps {
  status: SpeechStatus;
  autoScrollActive: boolean;
  settings: PrompterSettings;
  debugOpen: boolean;
  onToggleListening: () => void;
  onToggleAutoScroll: () => void;
  onAdjustFontSize: (delta: number) => void;
  onUpdateSettings: (patch: Partial<PrompterSettings>) => void;
  onToggleMirror: () => void;
  onToggleDebug: () => void;
  onExit: () => void;
}

const STATUS_LABELS: Record<SpeechStatus, string> = {
  idle: 'En espera',
  listening: 'Escuchando',
  reconnecting: 'Reconectando…',
  paused: 'Pausado',
  error: 'Error',
  unsupported: 'No soportado',
};

/**
 * Minimal auto-dimming top control bar for the teleprompter recording view.
 */
export function PrompterHud({
  status,
  autoScrollActive,
  settings,
  debugOpen,
  onToggleListening,
  onToggleAutoScroll,
  onAdjustFontSize,
  onUpdateSettings,
  onToggleMirror,
  onToggleDebug,
  onExit,
}: PrompterHudProps) {
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const autoScrollSpeedId = useId();
  const columnWidthId = useId();

  const isListening = status === 'listening' || status === 'reconnecting';
  const shouldDim = status === 'listening' && !shortcutsOpen;

  return (
    <header
      className="prompter-hud"
      data-dimmed={shouldDim ? 'true' : 'false'}
      aria-label="Controles del prompter"
    >
      <div className="hud-group hud-group-playback">
        <span className="hud-status" data-status={status}>
          <span className="hud-status-dot" aria-hidden="true" />
          <span className="hud-status-label">{STATUS_LABELS[status]}</span>
        </span>

        <button
          type="button"
          className="hud-button"
          onClick={onToggleListening}
          aria-pressed={isListening}
          title="Pausar o reanudar escucha (Espacio)"
        >
          {isListening ? 'Pausar' : 'Escuchar'}
        </button>

        <button
          type="button"
          className="hud-button"
          onClick={onToggleAutoScroll}
          aria-pressed={autoScrollActive}
          title="Scroll automático constante (S)"
        >
          Auto-scroll
        </button>

        <div className="hud-slider-control" title="Velocidad de auto-scroll (px/s)">
          <label htmlFor={autoScrollSpeedId} className="hud-slider-label">
            Velocidad<span className="visually-hidden"> de auto-scroll</span>
          </label>
          <input
            id={autoScrollSpeedId}
            type="range"
            min={15}
            max={180}
            step={5}
            value={settings.autoScrollPxPerSec}
            onChange={(event) =>
              onUpdateSettings({ autoScrollPxPerSec: Number(event.target.value) })
            }
          />
        </div>
      </div>

      <div className="hud-group hud-group-display">
        <div className="hud-font-controls" role="group" aria-label="Tamaño de fuente">
          <button
            type="button"
            className="hud-button hud-button-compact"
            onClick={() => onAdjustFontSize(-4)}
            aria-label="Reducir tamaño de fuente"
            title="Reducir fuente (-)"
          >
            A-
          </button>
          <span className="hud-font-value">{settings.fontSizePx}px</span>
          <button
            type="button"
            className="hud-button hud-button-compact"
            onClick={() => onAdjustFontSize(4)}
            aria-label="Aumentar tamaño de fuente"
            title="Aumentar fuente (+)"
          >
            A+
          </button>
        </div>

        <div className="hud-slider-control" title="Ancho de columna (modo cámara a ancho)">
          <label htmlFor={columnWidthId} className="hud-slider-label">
            Ancho<span className="visually-hidden"> de columna</span>
          </label>
          <input
            id={columnWidthId}
            type="range"
            min={360}
            max={1000}
            step={20}
            value={settings.columnWidthPx}
            onChange={(event) =>
              onUpdateSettings({ columnWidthPx: Number(event.target.value) })
            }
          />
        </div>

        <button
          type="button"
          className="hud-button"
          onClick={onToggleMirror}
          aria-pressed={settings.mirror}
          title="Modo espejo horizontal (M)"
        >
          Espejo
        </button>

        <button
          type="button"
          className="hud-button"
          onClick={onToggleDebug}
          aria-pressed={debugOpen}
          title="Mostrar panel de depuración (D)"
        >
          Debug
        </button>

        <div className="hud-shortcuts-wrapper">
          <button
            type="button"
            className="hud-button hud-button-compact"
            onClick={() => setShortcutsOpen((prev) => !prev)}
            aria-label="Atajos de teclado"
            aria-expanded={shortcutsOpen}
            title="Ver atajos de teclado"
          >
            ?
          </button>

          {shortcutsOpen && (
            <div
              className="hud-shortcuts-popover"
              role="dialog"
              aria-label="Atajos de teclado"
            >
              <div className="hud-shortcuts-title">Atajos de teclado</div>
              <dl className="hud-shortcuts-list">
                <div className="hud-shortcut-row">
                  <dt>Espacio</dt>
                  <dd>Pausar / Escuchar</dd>
                </div>
                <div className="hud-shortcut-row">
                  <dt>R</dt>
                  <dd>Reiniciar bloque actual</dd>
                </div>
                <div className="hud-shortcut-row">
                  <dt>S</dt>
                  <dd>Auto-scroll constante</dd>
                </div>
                <div className="hud-shortcut-row">
                  <dt>↑ / ↓</dt>
                  <dd>Scroll manual y re-anclaje</dd>
                </div>
                <div className="hud-shortcut-row">
                  <dt>M</dt>
                  <dd>Espejo horizontal</dd>
                </div>
                <div className="hud-shortcut-row">
                  <dt>D</dt>
                  <dd>Panel de depuración</dd>
                </div>
                <div className="hud-shortcut-row">
                  <dt>+ / -</dt>
                  <dd>Tamaño de fuente</dd>
                </div>
                <div className="hud-shortcut-row">
                  <dt>Click</dt>
                  <dd>Saltar a una palabra</dd>
                </div>
                <div className="hud-shortcut-row">
                  <dt>Esc</dt>
                  <dd>Volver al editor</dd>
                </div>
              </dl>
            </div>
          )}
        </div>

        <button
          type="button"
          className="hud-button hud-button-exit"
          onClick={onExit}
          title="Volver al editor (Esc)"
        >
          Editar
        </button>
      </div>
    </header>
  );
}
