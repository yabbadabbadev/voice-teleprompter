import type { AlignmentResult, SpeechStatus } from '../core/types';

export interface DebugDrawerProps {
  status: SpeechStatus;
  errorMessage: string | null;
  finalText: string;
  interimText: string;
  lastAlignment: AlignmentResult | null;
  cursorWordIndex: number;
  blockIndex: number;
  totalWords: number;
  totalBlocks: number;
}

const MAX_FINAL_TAIL_CHARS = 120;

function tailText(text: string, maxChars: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) {
    return trimmed;
  }
  return `…${trimmed.slice(-maxChars)}`;
}

/**
 * Compact bottom-right debug overlay inspecting live STT transcripts and alignment metrics.
 */
export function DebugDrawer({
  status,
  errorMessage,
  finalText,
  interimText,
  lastAlignment,
  cursorWordIndex,
  blockIndex,
  totalWords,
  totalBlocks,
}: DebugDrawerProps) {
  const scoreDisplay = lastAlignment ? lastAlignment.score.toFixed(2) : '—';
  const tailDisplay =
    lastAlignment && lastAlignment.spokenTail.length > 0
      ? lastAlignment.spokenTail.join(' ')
      : '—';

  return (
    <aside
      className="debug-drawer"
      data-testid="debug-drawer"
      aria-label="Panel de depuración"
    >
      <div className="debug-header">
        <span className="debug-title">Debug STT / Alineación</span>
        <span className="debug-badge" data-status={status}>
          {status}
        </span>
      </div>

      {errorMessage && (
        <div className="debug-row debug-error">
          <span className="debug-label">Error</span>
          <span className="debug-value">{errorMessage}</span>
        </div>
      )}

      <div className="debug-metrics">
        <div className="debug-metric">
          <span className="debug-label">Palabra</span>
          <span className="debug-value">
            {cursorWordIndex} ({totalWords > 0 ? cursorWordIndex + 1 : 0}/{totalWords})
          </span>
        </div>
        <div className="debug-metric">
          <span className="debug-label">Bloque</span>
          <span className="debug-value">
            {blockIndex} ({totalBlocks > 0 ? blockIndex + 1 : 0}/{totalBlocks})
          </span>
        </div>
        <div className="debug-metric">
          <span className="debug-label">Score</span>
          <span className="debug-value">{scoreDisplay}</span>
        </div>
      </div>

      <div className="debug-row">
        <span className="debug-label">Cola normalizada</span>
        <span className="debug-value debug-mono">{tailDisplay}</span>
      </div>

      <div className="debug-row">
        <span className="debug-label">Final</span>
        <span className="debug-value debug-mono">
          {finalText.trim() ? tailText(finalText, MAX_FINAL_TAIL_CHARS) : '—'}
        </span>
      </div>

      <div className="debug-row">
        <span className="debug-label">Parcial</span>
        <span className="debug-value debug-mono debug-interim">
          {interimText.trim() || '—'}
        </span>
      </div>
    </aside>
  );
}
