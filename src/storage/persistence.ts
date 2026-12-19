import type { PrompterSettings } from '../core/types';

const SCRIPT_STORAGE_KEY = 'voice-teleprompter:script';
const SETTINGS_STORAGE_KEY = 'voice-teleprompter:settings';

export const DEFAULT_SCRIPT = [
  '¿Sabías que la mayoría de vídeos pierden a la audiencia en los primeros tres segundos?',
  'Hoy te muestro tres ajustes rápidos para mantener el ritmo sin sonar robótico.',
  'Vamos directo al primero: escribe frases cortas y deja una línea en blanco entre cada gancho.',
].join('\n\n');

export const DEFAULT_SETTINGS: PrompterSettings = {
  fontSizePx: 44,
  columnWidthPx: 680,
  lineHeight: 1.45,
  readingZonePercent: 28,
  mirror: false,
  autoScrollPxPerSec: 55,
  lang: 'es-ES',
};

function isFinitePositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isFiniteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function sanitizeSettings(raw: unknown): PrompterSettings {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_SETTINGS };
  }

  const candidate = raw as Record<string, unknown>;

  return {
    fontSizePx: isFinitePositive(candidate.fontSizePx)
      ? candidate.fontSizePx
      : DEFAULT_SETTINGS.fontSizePx,
    columnWidthPx: isFinitePositive(candidate.columnWidthPx)
      ? candidate.columnWidthPx
      : DEFAULT_SETTINGS.columnWidthPx,
    lineHeight: isFinitePositive(candidate.lineHeight)
      ? candidate.lineHeight
      : DEFAULT_SETTINGS.lineHeight,
    readingZonePercent: isFiniteInRange(candidate.readingZonePercent, 0, 100)
      ? candidate.readingZonePercent
      : DEFAULT_SETTINGS.readingZonePercent,
    mirror:
      typeof candidate.mirror === 'boolean' ? candidate.mirror : DEFAULT_SETTINGS.mirror,
    autoScrollPxPerSec:
      typeof candidate.autoScrollPxPerSec === 'number' &&
      Number.isFinite(candidate.autoScrollPxPerSec) &&
      candidate.autoScrollPxPerSec >= 0
        ? candidate.autoScrollPxPerSec
        : DEFAULT_SETTINGS.autoScrollPxPerSec,
    lang:
      typeof candidate.lang === 'string' && candidate.lang.trim().length > 0
        ? candidate.lang.trim()
        : DEFAULT_SETTINGS.lang,
  };
}

/**
 * Loads the persisted plain-text script from localStorage, or returns the default Spanish starter script.
 */
export function loadScript(): string {
  try {
    const stored = localStorage.getItem(SCRIPT_STORAGE_KEY);
    return stored === null ? DEFAULT_SCRIPT : stored;
  } catch {
    return DEFAULT_SCRIPT;
  }
}

/**
 * Persists the plain-text script to localStorage.
 */
export function saveScript(text: string): void {
  try {
    localStorage.setItem(SCRIPT_STORAGE_KEY, text);
  } catch {
    // Ignore storage quota or restricted-context errors so editing never breaks.
  }
}

/**
 * Loads persisted prompter settings from localStorage, falling back per-field to defaults.
 */
export function loadSettings(): PrompterSettings {
  try {
    const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!stored) {
      return { ...DEFAULT_SETTINGS };
    }
    const parsed: unknown = JSON.parse(stored);
    return sanitizeSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Persists prompter settings to localStorage.
 */
export function saveSettings(settings: PrompterSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or restricted-context errors so controls remain responsive.
  }
}
