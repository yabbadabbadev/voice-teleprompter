import { useEffect, useId, useRef, useState } from 'react';
import {
  SHORTCUTS,
  SHORTCUT_BY_KEY_CODE,
  type ShortcutDefinition,
  type ShortcutScope,
} from '../data/shortcuts';

export interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  activeScope: 'editor' | 'prompter';
}

interface KeyCapSpec {
  code: string;
  label: string;
  span: number;
  rowSpan?: number;
}

const SCOPE_LABELS: Record<ShortcutScope, string> = {
  global: 'Global',
  editor: 'Editor',
  prompter: 'Prompter',
};

// ES-ISO 60-column (15u × 4 sub-units) keyboard rows.
const ES_ISO_TOP_ROW: readonly KeyCapSpec[] = [
  { code: 'Backquote', label: 'º', span: 4 },
  { code: 'Digit1', label: '1', span: 4 },
  { code: 'Digit2', label: '2', span: 4 },
  { code: 'Digit3', label: '3', span: 4 },
  { code: 'Digit4', label: '4', span: 4 },
  { code: 'Digit5', label: '5', span: 4 },
  { code: 'Digit6', label: '6', span: 4 },
  { code: 'Digit7', label: '7', span: 4 },
  { code: 'Digit8', label: '8', span: 4 },
  { code: 'Digit9', label: '9', span: 4 },
  { code: 'Digit0', label: '0', span: 4 },
  { code: 'Minus', label: '?', span: 4 },
  { code: 'Equal', label: '¡', span: 4 },
  { code: 'Backspace', label: '⌫', span: 8 },
];

const ES_ISO_QWERTY_ROW: readonly KeyCapSpec[] = [
  { code: 'Tab', label: 'Tab', span: 6 },
  { code: 'KeyQ', label: 'Q', span: 4 },
  { code: 'KeyW', label: 'W', span: 4 },
  { code: 'KeyE', label: 'E', span: 4 },
  { code: 'KeyR', label: 'R', span: 4 },
  { code: 'KeyT', label: 'T', span: 4 },
  { code: 'KeyY', label: 'Y', span: 4 },
  { code: 'KeyU', label: 'U', span: 4 },
  { code: 'KeyI', label: 'I', span: 4 },
  { code: 'KeyO', label: 'O', span: 4 },
  { code: 'KeyP', label: 'P', span: 4 },
  { code: 'BracketLeft', label: '`', span: 4 },
  { code: 'BracketRight', label: '+', span: 4 },
  { code: 'Enter', label: 'Enter', span: 6, rowSpan: 2 },
];

const ES_ISO_HOME_ROW: readonly KeyCapSpec[] = [
  { code: 'CapsLock', label: 'Bloq', span: 6 },
  { code: 'KeyA', label: 'A', span: 4 },
  { code: 'KeyS', label: 'S', span: 4 },
  { code: 'KeyD', label: 'D', span: 4 },
  { code: 'KeyF', label: 'F', span: 4 },
  { code: 'KeyG', label: 'G', span: 4 },
  { code: 'KeyH', label: 'H', span: 4 },
  { code: 'KeyJ', label: 'J', span: 4 },
  { code: 'KeyK', label: 'K', span: 4 },
  { code: 'KeyL', label: 'L', span: 4 },
  { code: 'Semicolon', label: 'Ñ', span: 4 },
  { code: 'Quote', label: '´', span: 4 },
  { code: 'Backslash', label: 'Ç', span: 4 },
];

const ES_ISO_SHIFT_ROW: readonly KeyCapSpec[] = [
  { code: 'ShiftLeft', label: '⇧', span: 5 },
  { code: 'IntlBackslash', label: '<', span: 4 },
  { code: 'KeyZ', label: 'Z', span: 4 },
  { code: 'KeyX', label: 'X', span: 4 },
  { code: 'KeyC', label: 'C', span: 4 },
  { code: 'KeyV', label: 'V', span: 4 },
  { code: 'KeyB', label: 'B', span: 4 },
  { code: 'KeyN', label: 'N', span: 4 },
  { code: 'KeyM', label: 'M', span: 4 },
  { code: 'Comma', label: ',', span: 4 },
  { code: 'Period', label: '.', span: 4 },
  { code: 'Slash', label: '-', span: 4 },
  { code: 'ShiftRight', label: '⇧', span: 11 },
];

const ES_ISO_BOTTOM_ROW: readonly KeyCapSpec[] = [
  { code: 'ControlLeft', label: 'Ctrl', span: 5 },
  { code: 'AltLeft', label: '⌥', span: 5 },
  { code: 'MetaLeft', label: '⌘', span: 5 },
  { code: 'Space', label: 'Espacio', span: 21 },
  { code: 'MetaRight', label: '⌘', span: 4 },
  { code: 'AltRight', label: '⌥', span: 4 },
  { code: 'ArrowLeft', label: '←', span: 4 },
  { code: 'ArrowUp', label: '↑', span: 4 },
  { code: 'ArrowDown', label: '↓', span: 4 },
  { code: 'ArrowRight', label: '→', span: 4 },
];

const ES_ISO_ROWS: readonly (readonly KeyCapSpec[])[] = [
  ES_ISO_TOP_ROW,
  ES_ISO_QWERTY_ROW,
  ES_ISO_HOME_ROW,
  ES_ISO_SHIFT_ROW,
  ES_ISO_BOTTOM_ROW,
];

function defaultShortcutForScope(activeScope: 'editor' | 'prompter'): string {
  const match = SHORTCUTS.find((shortcut) => shortcut.scope === activeScope);
  return match?.id ?? SHORTCUTS[0].id;
}

function isOutsideDialogRect(
  dialog: HTMLDialogElement,
  clientX: number,
  clientY: number,
): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

/**
 * Native modal `<dialog>` displaying an interactive ES-ISO visual keyboard
 * diagram of teleprompter and editor shortcuts.
 */
export function KeyboardShortcutsModal({
  open,
  onClose,
  activeScope,
}: KeyboardShortcutsModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pointerDownOutsideRef = useRef(false);
  const titleId = useId();
  const detailId = useId();

  const [selectedId, setSelectedId] = useState<string>(() =>
    defaultShortcutForScope(activeScope),
  );
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setSelectedId(defaultShortcutForScope(activeScope));
    }
  }

  // Sync React `open` state with native top-layer showModal() / close().
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari fallback for light-dismiss when native `closedBy` is unsupported.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog || 'closedBy' in HTMLDialogElement.prototype) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      pointerDownOutsideRef.current =
        event.target === dialog &&
        isOutsideDialogRect(dialog, event.clientX, event.clientY);
    };

    const handlePointerUp = (event: PointerEvent) => {
      const startedOutside = pointerDownOutsideRef.current;
      pointerDownOutsideRef.current = false;
      if (
        startedOutside &&
        event.target === dialog &&
        isOutsideDialogRect(dialog, event.clientX, event.clientY)
      ) {
        dialog.close();
      }
    };

    const handlePointerCancel = () => {
      pointerDownOutsideRef.current = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    dialog.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
      dialog.removeEventListener('pointercancel', handlePointerCancel);
      pointerDownOutsideRef.current = false;
    };
  }, [open]);

  const selectedShortcut: ShortcutDefinition =
    SHORTCUTS.find((shortcut) => shortcut.id === selectedId) ?? SHORTCUTS[0];

  const handleCloseClick = () => {
    const dialog = dialogRef.current;
    if (dialog?.open) {
      dialog.close();
    } else {
      onClose();
    }
  };

  const renderKeyCap = (keySpec: KeyCapSpec) => {
    const shortcut = SHORTCUT_BY_KEY_CODE.get(keySpec.code);
    const gridStyle = {
      gridColumn: `span ${keySpec.span}`,
      ...(keySpec.rowSpan ? { gridRow: `span ${keySpec.rowSpan}` } : undefined),
    };

    if (!shortcut) {
      return (
        <span
          key={keySpec.code}
          className="keyboard-key"
          style={gridStyle}
        >
          {keySpec.label}
        </span>
      );
    }

    const isSelected = shortcut.id === selectedShortcut.id;
    const isInScope =
      shortcut.scope === 'global' || shortcut.scope === activeScope;

    return (
      <button
        key={keySpec.code}
        type="button"
        className="keyboard-key keyboard-key-bound"
        style={gridStyle}
        data-shortcut-id={shortcut.id}
        data-in-scope={isInScope ? 'true' : 'false'}
        aria-pressed={isSelected}
        aria-label={`${shortcut.keyLabel}: ${shortcut.action}`}
        aria-describedby={detailId}
        onClick={() => setSelectedId(shortcut.id)}
        onFocus={() => setSelectedId(shortcut.id)}
        onMouseEnter={() => setSelectedId(shortcut.id)}
      >
        {shortcut.keyLabel}
      </button>
    );
  };

  const closedByAttr = { closedby: 'any' } as Record<string, string>;
  const escapeShortcut = SHORTCUT_BY_KEY_CODE.get('Escape');

  return (
    <dialog
      ref={dialogRef}
      className="shortcuts-modal"
      aria-labelledby={titleId}
      onClose={onClose}
      {...closedByAttr}
    >
      <div className="shortcuts-modal-panel">
        <header className="shortcuts-modal-header">
          <div>
            <h1 id={titleId} className="shortcuts-modal-title">
              Atajos de teclado
            </h1>
            <p className="shortcuts-modal-subtitle">
              Vista activa: {SCOPE_LABELS[activeScope]}. Haz clic o navega con Tab
              sobre las teclas resaltadas.
            </p>
          </div>
          <button
            type="button"
            className="shortcuts-close-button"
            autoFocus
            onClick={handleCloseClick}
          >
            Cerrar
          </button>
        </header>

        <div
          id={detailId}
          className="shortcuts-detail"
          data-testid="shortcut-detail"
          aria-live="polite"
        >
          <span className="shortcuts-detail-key">
            {selectedShortcut.keyLabel}
          </span>{' '}
          <span className="shortcuts-detail-action">
            {selectedShortcut.action}
          </span>{' '}
          <span
            className="shortcuts-detail-scope"
            data-scope={selectedShortcut.scope}
          >
            {SCOPE_LABELS[selectedShortcut.scope]}
          </span>
        </div>

        <div
          className="keyboard-diagram-scroll"
          tabIndex={0}
          role="region"
          aria-label="Diagrama de teclado ES-ISO"
        >
          <div className="keyboard-diagram">
            <div className="keyboard-top-bar">
              {escapeShortcut && (
                <button
                  type="button"
                  className="keyboard-key keyboard-key-bound keyboard-key-esc"
                  data-shortcut-id={escapeShortcut.id}
                  data-in-scope="true"
                  aria-pressed={escapeShortcut.id === selectedShortcut.id}
                  aria-label={`${escapeShortcut.keyLabel}: ${escapeShortcut.action}`}
                  aria-describedby={detailId}
                  onClick={() => setSelectedId(escapeShortcut.id)}
                  onFocus={() => setSelectedId(escapeShortcut.id)}
                  onMouseEnter={() => setSelectedId(escapeShortcut.id)}
                >
                  {escapeShortcut.keyLabel}
                </button>
              )}
              <span className="keyboard-legend">
                Distribución ES-ISO · Teclas iluminadas con atajo
              </span>
            </div>

            <div className="keyboard-grid">
              {ES_ISO_ROWS.flatMap((row) => row.map(renderKeyCap))}
            </div>
          </div>
        </div>

        <dl className="shortcuts-summary-list">
          {SHORTCUTS.map((shortcut) => (
            <div
              key={shortcut.id}
              className="shortcuts-summary-row"
              data-selected={shortcut.id === selectedShortcut.id ? 'true' : 'false'}
            >
              <dt>{shortcut.keyLabel}</dt>
              <dd>{shortcut.action}</dd>
            </div>
          ))}
        </dl>

        <p className="shortcuts-note">
          Durante la lectura también puedes hacer clic en cualquier palabra para
          saltar directamente a ella.
        </p>
      </div>
    </dialog>
  );
}
