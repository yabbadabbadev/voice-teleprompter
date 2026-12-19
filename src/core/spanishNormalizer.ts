const SPANISH_NUMBERS = new Map<string, string>([
  ['cero', '0'],
  ['uno', '1'],
  ['dos', '2'],
  ['tres', '3'],
  ['cuatro', '4'],
  ['cinco', '5'],
  ['seis', '6'],
  ['siete', '7'],
  ['ocho', '8'],
  ['nueve', '9'],
  ['diez', '10'],
  ['once', '11'],
  ['doce', '12'],
  ['trece', '13'],
  ['catorce', '14'],
  ['quince', '15'],
  ['dieciseis', '16'],
  ['diecisiete', '17'],
  ['dieciocho', '18'],
  ['diecinueve', '19'],
  ['veinte', '20'],
  ['veintiuno', '21'],
  ['veintidos', '22'],
  ['veintitres', '23'],
  ['veinticuatro', '24'],
  ['veinticinco', '25'],
  ['veintiseis', '26'],
  ['veintisiete', '27'],
  ['veintiocho', '28'],
  ['veintinueve', '29'],
  ['treinta', '30'],
  ['cuarenta', '40'],
  ['cincuenta', '50'],
  ['sesenta', '60'],
  ['setenta', '70'],
  ['ochenta', '80'],
  ['noventa', '90'],
  ['cien', '100'],
  ['ciento', '100'],
  ['mil', '1000'],
]);

const SPANISH_STOPWORDS = new Set<string>([
  'a',
  'al',
  'algo',
  'ante',
  'como',
  'con',
  'cuando',
  'de',
  'del',
  'desde',
  'donde',
  'e',
  'el',
  'ella',
  'ellas',
  'ellos',
  'en',
  'entre',
  'era',
  'es',
  'esa',
  'esas',
  'ese',
  'eso',
  'esos',
  'esta',
  'estan',
  'estas',
  'este',
  'esto',
  'estos',
  'fue',
  'ha',
  'hacia',
  'han',
  'hasta',
  'hay',
  'he',
  'la',
  'las',
  'le',
  'les',
  'lo',
  'los',
  'mas',
  'me',
  'mi',
  'mis',
  'muy',
  'ni',
  'no',
  'nos',
  'o',
  'os',
  'para',
  'pero',
  'por',
  'porque',
  'que',
  'quien',
  'se',
  'ser',
  'si',
  'sin',
  'sino',
  'sobre',
  'son',
  'su',
  'sus',
  'tambien',
  'te',
  'tu',
  'tus',
  'u',
  'un',
  'una',
  'unas',
  'unos',
  'y',
  'ya',
  'yo',
]);

function stripDiacriticsLower(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

/**
 * Normalizes Spanish number words (e.g. "tres", "diez", "cien") to canonical digit strings.
 */
export function normalizeSpanishNumber(token: string): string {
  const key = stripDiacriticsLower(token.trim());
  return SPANISH_NUMBERS.get(key) ?? token;
}

/**
 * Normalizes a raw Spanish word token by stripping diacritics, punctuation,
 * lowercasing, and canonicalizing Spanish number words.
 */
export function normalizeSpanishToken(raw: string): string {
  const cleaned = stripDiacriticsLower(raw).replace(/[^a-z0-9]/g, '');
  if (!cleaned) {
    return '';
  }
  return normalizeSpanishNumber(cleaned);
}

/**
 * Maps a normalized Spanish token to a phonetic key handling common STT equivalences
 * (`v` -> `b`, silent leading `h` when not `ch`).
 */
export function toPhoneticKey(normalized: string): string {
  if (!normalized) {
    return '';
  }
  return normalized.replace(/^h+/, '').replace(/v/g, 'b');
}

/**
 * Returns true if the normalized Spanish token is a common function word / stopword.
 */
export function isSpanishStopword(normalized: string): boolean {
  return SPANISH_STOPWORDS.has(normalized);
}

/**
 * Computes normalized Levenshtein edit distance in [0, 1], where 0 means identical
 * and 1 means completely different.
 */
export function normalizedLevenshtein(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) {
    return 0;
  }
  if (a.length === 0 || b.length === 0) {
    return 1;
  }

  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    const charA = a[i - 1];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = charA === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[b.length] / maxLen;
}

/**
 * Tokenizes Spanish text into normalized non-empty tokens.
 */
export function tokenizeSpanishText(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) {
    return [];
  }
  const tokens: string[] = [];
  for (const part of trimmed.split(/\s+/)) {
    const normalized = normalizeSpanishToken(part);
    if (normalized) {
      tokens.push(normalized);
    }
  }
  return tokens;
}
