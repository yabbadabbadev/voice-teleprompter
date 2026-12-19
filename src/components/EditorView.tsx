import type { KeyboardEvent } from 'react';
import { parseScript } from '../core/scriptParser';

export interface EditorViewProps {
  script: string;
  onChange: (text: string) => void;
  onStart: () => void;
}

/**
 * Plain-text dark-mode script editor showing live hook-block and word counts.
 */
export function EditorView({ script, onChange, onStart }: EditorViewProps) {
  const parsed = parseScript(script);
  const blockCount = parsed.blocks.length;
  const wordCount = parsed.tokens.length;
  const canStart = wordCount > 0;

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
          <div className="editor-stats" aria-live="polite">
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
            className="editor-start-button"
            disabled={!canStart}
            onClick={onStart}
          >
            Iniciar Prompter
          </button>
        </div>
      </header>

      <div className="editor-body">
        <textarea
          className="editor-textarea"
          aria-label="Guion"
          value={script}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Escribe aquí tus frases gancho..."
          spellCheck={false}
        />
      </div>

      <footer className="editor-footer">
        <span>Guardado automático local</span>
        <span>Atajo: ⌘ / Ctrl + Enter para iniciar</span>
      </footer>
    </section>
  );
}
