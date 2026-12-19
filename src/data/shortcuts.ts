export type ShortcutScope = 'editor' | 'prompter' | 'global';

export interface ShortcutDefinition {
  id: string;
  keyLabel: string;
  keyCode: string;
  action: string;
  scope: ShortcutScope;
}

export const SHORTCUTS: readonly ShortcutDefinition[] = [
  {
    id: 'help',
    keyLabel: '?',
    keyCode: 'Minus',
    action: 'Mostrar atajos de teclado',
    scope: 'global',
  },
  {
    id: 'escape',
    keyLabel: 'Esc',
    keyCode: 'Escape',
    action: 'Cerrar modal o volver al editor',
    scope: 'global',
  },
  {
    id: 'enter',
    keyLabel: 'Enter',
    keyCode: 'Enter',
    action: 'Iniciar prompter (⌘ / Ctrl + Enter)',
    scope: 'editor',
  },
  {
    id: 'space',
    keyLabel: 'Espacio',
    keyCode: 'Space',
    action: 'Pausar o reanudar escucha',
    scope: 'prompter',
  },
  {
    id: 'restart',
    keyLabel: 'R',
    keyCode: 'KeyR',
    action: 'Reiniciar bloque actual',
    scope: 'prompter',
  },
  {
    id: 'autoscroll',
    keyLabel: 'S',
    keyCode: 'KeyS',
    action: 'Auto-scroll constante',
    scope: 'prompter',
  },
  {
    id: 'scroll-up',
    keyLabel: '↑',
    keyCode: 'ArrowUp',
    action: 'Scroll manual arriba y re-anclaje',
    scope: 'prompter',
  },
  {
    id: 'scroll-down',
    keyLabel: '↓',
    keyCode: 'ArrowDown',
    action: 'Scroll manual abajo y re-anclaje',
    scope: 'prompter',
  },
  {
    id: 'font-up',
    keyLabel: '+',
    keyCode: 'BracketRight',
    action: 'Aumentar tamaño de fuente',
    scope: 'prompter',
  },
  {
    id: 'font-down',
    keyLabel: '-',
    keyCode: 'Slash',
    action: 'Reducir tamaño de fuente',
    scope: 'prompter',
  },
  {
    id: 'mirror',
    keyLabel: 'M',
    keyCode: 'KeyM',
    action: 'Espejo horizontal',
    scope: 'prompter',
  },
  {
    id: 'debug',
    keyLabel: 'D',
    keyCode: 'KeyD',
    action: 'Panel de depuración',
    scope: 'prompter',
  },
] as const;

export const SHORTCUT_BY_KEY_CODE: ReadonlyMap<string, ShortcutDefinition> = new Map(
  SHORTCUTS.map((shortcut) => [shortcut.keyCode, shortcut]),
);
