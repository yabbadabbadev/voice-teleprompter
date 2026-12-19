import { describe, it, expect } from 'vitest';
import {
  normalizeSpanishToken,
  normalizeSpanishNumber,
  toPhoneticKey,
  isSpanishStopword,
  normalizedLevenshtein,
  tokenizeSpanishText,
} from '../src/core/spanishNormalizer';

describe('spanishNormalizer', () => {
  it('strips diacritics, inverted Spanish punctuation, and lowercases', () => {
    expect(normalizeSpanishToken('¿Sabías')).toBe('sabias');
    expect(normalizeSpanishToken('¡Increíble!')).toBe('increible');
    expect(normalizeSpanishToken('pingüino,')).toBe('pinguino');
    expect(normalizeSpanishToken('español.')).toBe('espanol');
    expect(normalizeSpanishToken('—')).toBe('');
    expect(normalizeSpanishToken('«Hola»...')).toBe('hola');
  });

  it('normalizes Spanish number words and digits to a common canonical form', () => {
    expect(normalizeSpanishNumber('3')).toBe('3');
    expect(normalizeSpanishNumber('tres')).toBe('3');
    expect(normalizeSpanishNumber('diez')).toBe('10');
    expect(normalizeSpanishNumber('veinte')).toBe('20');
    expect(normalizeSpanishNumber('cien')).toBe('100');
    expect(normalizeSpanishNumber('cero')).toBe('0');
    expect(normalizeSpanishNumber('uno')).toBe('1');
    expect(normalizeSpanishNumber('cincuenta')).toBe('50');
    expect(normalizeSpanishNumber('ciento')).toBe('100');
    expect(normalizeSpanishNumber('mil')).toBe('1000');
    expect(normalizeSpanishNumber('camara')).toBe('camara');
    expect(normalizeSpanishNumber('constructor')).toBe('constructor');
    expect(normalizeSpanishToken('constructor')).toBe('constructor');
    expect(normalizeSpanishToken('toString')).toBe('tostring');
  });

  it('maps Spanish phonetic equivalences (v->b, silent leading h)', () => {
    expect(toPhoneticKey('vamos')).toBe('bamos');
    expect(toPhoneticKey('hablar')).toBe('ablar');
    expect(toPhoneticKey('hola')).toBe('ola');
    expect(toPhoneticKey('chico')).toBe('chico');
    expect(toPhoneticKey('huevo')).toBe('uebo');
    expect(toPhoneticKey('')).toBe('');
  });

  it('identifies Spanish stopwords vs content words', () => {
    expect(isSpanishStopword('de')).toBe(true);
    expect(isSpanishStopword('que')).toBe(true);
    expect(isSpanishStopword('para')).toBe(true);
    expect(isSpanishStopword('camara')).toBe(false);
    expect(isSpanishStopword('gancho')).toBe(false);
  });

  it('computes normalized Levenshtein distance in [0, 1]', () => {
    expect(normalizedLevenshtein('teleprompter', 'teleprompter')).toBe(0);
    expect(normalizedLevenshtein('', '')).toBe(0);
    expect(normalizedLevenshtein('', 'abc')).toBe(1);
    expect(normalizedLevenshtein('abc', '')).toBe(1);
    expect(normalizedLevenshtein('grabar', 'grabas')).toBeLessThanOrEqual(0.25);
    expect(normalizedLevenshtein('camara', 'elefante')).toBeGreaterThan(0.5);
  });

  it('tokenizes Spanish hooks with numbers and inverted punctuation', () => {
    expect(tokenizeSpanishText('¿Sabías que 3 de cada 10?')).toEqual([
      'sabias', 'que', '3', 'de', 'cada', '10',
    ]);
    expect(tokenizeSpanishText('sabías que tres de cada diez')).toEqual([
      'sabias', 'que', '3', 'de', 'cada', '10',
    ]);
    expect(tokenizeSpanishText('  —  ¡Hola, mundo!  ')).toEqual([
      'hola', 'mundo',
    ]);
  });
});
