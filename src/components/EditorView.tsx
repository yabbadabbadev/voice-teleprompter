import { useEffect, useRef, useState } from 'react';
import type {
  ChangeEvent,
  DragEvent,
  KeyboardEvent,
} from 'react';
import {
  mergeScriptContent,
  normalizeLineEndings,
  validateScriptFileSelection,
} from '../core/scriptDocument';
import type { ScriptImportMode } from '../core/scriptDocument';
import { version } from '../../package.json';
import { parseScript } from '../core/scriptParser';
import { formatTimestamp } from '../core/timeline';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

const APP_VERSION_LABEL = `v${version}`;
const FORMAT_GUIDE_URL =
  'https://github.com/yabbadabbadev/voice-teleprompter/blob/main/docs/script-format.md';

export interface EditorViewProps {
  script: string;
  onChange: (text: string) => void;
  onStart: () => void;
  onOpenShortcuts: () => void;
}

interface PendingImport {
  fileName: string;
  content: string;
}

function isFileDrag(dataTransfer: DataTransfer | null): boolean {
  return dataTransfer !== null && Array.from(dataTransfer.types).includes('Files');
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
  const sectionCount = parsed.timeline ? parsed.timeline.sections.length : 0;
  const totalDurationLabel = parsed.timeline
    ? formatTimestamp(parsed.timeline.totalDurationSec)
    : null;
  const canStart = wordCount > 0;
  const isOnline = useOnlineStatus();

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const shouldFocusConfirmRef = useRef(false);
  const dragDepthRef = useRef(0);
  const importRequestIdRef = useRef(0);
  const scriptRef = useRef(script);

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);

  useEffect(() => {
    scriptRef.current = script;
  }, [script]);

  useEffect(() => {
    if (pendingImport && shouldFocusConfirmRef.current) {
      shouldFocusConfirmRef.current = false;
      confirmRef.current?.focus();
    }
  }, [pendingImport]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      if (canStart) {
        onStart();
      }
    }
  };

  const processFiles = async (files: ReadonlyArray<File>) => {
    if (files.length === 0) {
      return;
    }

    const validation = validateScriptFileSelection(files);
    if (!validation.ok) {
      setImportError(validation.message);
      return;
    }

    const file = files[0];
    const requestId = importRequestIdRef.current + 1;
    importRequestIdRef.current = requestId;
    setImportError(null);

    let rawText: string;
    try {
      rawText = await file.text();
    } catch {
      if (requestId === importRequestIdRef.current) {
        setImportError('No se pudo leer el archivo.');
      }
      return;
    }

    if (requestId !== importRequestIdRef.current) {
      return;
    }

    const normalized = normalizeLineEndings(rawText);
    if (normalized.trim().length === 0) {
      setImportError('El archivo está vacío.');
      return;
    }

    if (scriptRef.current.trim().length === 0) {
      setPendingImport(null);
      onChange(normalized);
      return;
    }

    shouldFocusConfirmRef.current = true;
    setPendingImport({
      fileName: file.name,
      content: normalized,
    });
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = event.currentTarget.files
      ? Array.from(event.currentTarget.files)
      : [];
    event.currentTarget.value = '';
    void processFiles(selectedFiles);
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(event.dataTransfer)) {
      return;
    }
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(event.dataTransfer)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setIsDraggingFile(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(event.dataTransfer)) {
      return;
    }
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(event.dataTransfer)) {
      return;
    }
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
    void processFiles(Array.from(event.dataTransfer.files));
  };

  const applyPendingImport = (mode: ScriptImportMode) => {
    if (!pendingImport) {
      return;
    }
    onChange(mergeScriptContent(script, pendingImport.content, mode));
    setPendingImport(null);
    textareaRef.current?.focus();
  };

  const cancelPendingImport = () => {
    setPendingImport(null);
    textareaRef.current?.focus();
  };

  const handleConfirmKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelPendingImport();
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
            {parsed.timeline && (
              <>
                <span className="editor-stat">
                  {sectionCount} {sectionCount === 1 ? 'sección' : 'secciones'}
                </span>
                <span className="editor-stat-divider" aria-hidden="true">
                  ·
                </span>
                <span className="editor-stat">{totalDurationLabel}</span>
                <span className="editor-stat-divider" aria-hidden="true">
                  ·
                </span>
              </>
            )}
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
        <div className="editor-label-row">
          <label htmlFor="script-editor" className="editor-label">
            Guion
          </label>
          <div className="editor-label-actions">
            <a
              className="editor-format-link"
              href={FORMAT_GUIDE_URL}
              target="_blank"
              rel="noreferrer"
            >
              Formato de tiempos
            </a>
            <button
              type="button"
              className="editor-upload-button"
              onClick={() => fileInputRef.current?.click()}
            >
              Cargar archivo
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            className="visually-hidden"
            accept=".txt,.md,text/plain,text/markdown"
            tabIndex={-1}
            aria-hidden="true"
            onChange={handleFileInputChange}
          />
        </div>

        {importError && (
          <div className="editor-import-alert" role="alert">
            <span>{importError}</span>
            <button
              type="button"
              className="editor-import-dismiss"
              onClick={() => setImportError(null)}
            >
              Cerrar aviso
            </button>
          </div>
        )}

        {pendingImport && (
          <div
            ref={confirmRef}
            className="editor-import-confirm"
            role="region"
            aria-label="Confirmar importación de guion"
            tabIndex={-1}
            onKeyDown={handleConfirmKeyDown}
          >
            <p className="editor-import-confirm-text" aria-live="polite">
              Ya hay un guion en el editor. ¿Qué quieres hacer con «{pendingImport.fileName}»?
            </p>
            <div className="editor-import-actions">
              <button
                type="button"
                className="editor-import-button editor-import-button--primary"
                onClick={() => applyPendingImport('replace')}
              >
                Reemplazar
              </button>
              <button
                type="button"
                className="editor-import-button"
                onClick={() => applyPendingImport('append')}
              >
                Añadir al final
              </button>
              <button
                type="button"
                className="editor-import-button editor-import-button--ghost"
                onClick={cancelPendingImport}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        <div
          className={`editor-dropzone${isDraggingFile ? ' editor-dropzone--active' : ''}`}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <textarea
            ref={textareaRef}
            id="script-editor"
            className="editor-textarea"
            aria-describedby="script-editor-stats script-editor-hint"
            value={script}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Escribe aquí tus frases gancho..."
            spellCheck={false}
          />
          {isDraggingFile && (
            <div className="editor-drop-overlay" aria-hidden="true">
              Suelta tu archivo .txt o .md aquí
            </div>
          )}
        </div>
      </div>

      <footer className="editor-footer">
        <span>Guardado automático local</span>
        <div className="editor-footer-meta">
          <span id="script-editor-hint">Atajo: ⌘ / Ctrl + Enter para iniciar</span>
          <span
            className="editor-version"
            title={`Versión de la compilación: ${APP_VERSION_LABEL}`}
          >
            {APP_VERSION_LABEL}
          </span>
        </div>
      </footer>
    </section>
  );
}
