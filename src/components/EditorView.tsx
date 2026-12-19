import type { KeyboardEvent } from 'react';
import { parseScript } from '../core/scriptParser';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export interface EditorViewProps {
  script: string;
  onChange: (text: string) => void;
  onStart: () => void;
  onOpenShortcuts: () => void;
}

/**
 * Plain-text dark-mode script editor showing live hook-block and word counts.
 */
export function EditorView({
  script,
  onChange,
  onStart,
  onOpenShortcuts,
}: EditorViewProps) {
  const parsed = parseScript(script);
  const blockCount = parsed.blocks.length;
  const wordCount = parsed.tokens.length;
  const canStart = wordCount > 0;
  const isOnline = useOnlineStatus();

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      if (canStart) {
        onStart();
      }
    }
  };

  return (
    <section className="editor-view">
      <header className="editor-header">
        <div>
          <h1 className="editor-title">Voice Teleprompter</h1>
          <p className="editor-subtitle">
            Escribe tu guion en texto plano y separa cada frase gancho con una línea en blanco.
          </p>
        </div>
        <div className="editor-actions">
          <div id="script-editor-stats" className="editor-stats" aria-live="polite">
            <span className="editor-stat">
              {blockCount} {blockCount === 1 ? 'bloque' : 'bloques'}
            </span>
            <span className="editor-stat-divider" aria-hidden="true">
              ·
            </span>
            <span className="editor-stat">
              {wordCount} {wordCount === 1 ? 'palabra' : 'palabras'}
            </span>
          </div>
          <button
            type="button"
            className="editor-shortcuts-button"
            onClick={onOpenShortcuts}
            aria-label="Atajos de teclado"
            aria-haspopup="dialog"
            title="Ver atajos de teclado (?)"
          >
            ?
          </button>
          <button
            type="button"
            className="editor-start-button"
            disabled={!canStart}
            onClick={onStart}
          >
            Iniciar Prompter
          </button>
        </div>
      </header>

      {!isOnline && (
        <div className="offline-notice" role="status" aria-live="polite">
          <span className="offline-notice-dot" aria-hidden="true" />
          <span>
            Sin conexión: la edición y el auto-scroll siguen funcionando; el reconocimiento de voz requiere red.
          </span>
        </div>
      )}

      <div className="editor-body">
        <label htmlFor="script-editor" className="editor-label">
          Guion
        </label>
        <textarea
          id="script-editor"
          className="editor-textarea"
          aria-describedby="script-editor-stats script-editor-hint"
          value={script}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Escribe aquí tus frases gancho..."
          spellCheck={false}
        />
      </div>

      <footer className="editor-footer">
        <span>Guardado automático local</span>
        <span id="script-editor-hint">Atajo: ⌘ / Ctrl + Enter para iniciar</span>
      </footer>
    </section>
  );
}
