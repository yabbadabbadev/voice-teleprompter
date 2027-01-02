import { describe, it, expect } from 'vitest';
import { parseScript, DEFAULT_READING_WPM } from '../src/core/scriptParser';

describe('scriptParser', () => {
  it('splits plain text on blank lines into hook blocks with word indices', () => {
    const script = parseScript(
      '¿Sabías que 3 pasos bastan?\n\nAhora vamos a verlo en directo.'
    );
    expect(script.timeline).toBeNull();
    expect(script.blocks).toHaveLength(2);
    expect(script.blocks[0]).toMatchObject({
      index: 0,
      startWordIndex: 0,
      endWordIndex: 4,
      sectionIndex: null,
      cues: [],
    });
    expect(script.blocks[1]).toMatchObject({
      index: 1,
      startWordIndex: 5,
      endWordIndex: 10,
      sectionIndex: null,
      cues: [],
    });
    expect(script.tokens).toHaveLength(11);
    expect(script.tokens[0]).toMatchObject({
      index: 0,
      blockIndex: 0,
      wordInBlockIndex: 0,
      raw: '¿Sabías',
      normalized: 'sabias',
      phonetic: 'sabias',
      isStopword: false,
    });
    expect(script.tokens[2]).toMatchObject({
      raw: '3',
      normalized: '3',
    });
    expect(script.tokens[6]).toMatchObject({
      raw: 'vamos',
      normalized: 'vamos',
      phonetic: 'bamos',
      isStopword: false,
    });
  });

  it('handles empty or whitespace-only scripts safely', () => {
    expect(parseScript('   \n\n  ')).toEqual({
      blocks: [],
      tokens: [],
      timeline: null,
    });
    expect(parseScript('')).toEqual({
      blocks: [],
      tokens: [],
      timeline: null,
    });
  });

  it('skips punctuation-only tokens and empty blocks with CRLF', () => {
    const script = parseScript(
      'Primera línea — aquí.\r\n\r\n   \r\n\r\nSegunda\nlínea.'
    );
    expect(script.timeline).toBeNull();
    expect(script.blocks).toHaveLength(2);
    expect(script.blocks[0]).toMatchObject({
      index: 0,
      startWordIndex: 0,
      endWordIndex: 2,
      text: 'Primera línea — aquí.',
      sectionIndex: null,
      cues: [],
    });
    expect(script.blocks[1]).toMatchObject({
      index: 1,
      startWordIndex: 3,
      endWordIndex: 4,
      text: 'Segunda\nlínea.',
      sectionIndex: null,
      cues: [],
    });
    expect(script.tokens.map((t) => t.normalized)).toEqual([
      'primera',
      'linea',
      'aqui',
      'segunda',
      'linea',
    ]);
  });

  it('skips blocks that contain only punctuation tokens', () => {
    const script = parseScript('---\n\nHola mundo');
    expect(script.blocks).toHaveLength(1);
    expect(script.blocks[0]).toMatchObject({
      index: 0,
      startWordIndex: 0,
      endWordIndex: 1,
      text: 'Hola mundo',
    });
  });

  it('handles words matching Object.prototype property names like constructor', () => {
    const script = parseScript('El constructor habla');
    expect(script.tokens.map((t) => t.normalized)).toEqual([
      'el',
      'constructor',
      'habla',
    ]);
    expect(script.tokens[1].phonetic).toBe('constructor');
  });

  it('keeps > lines as spoken text when no timed section headers exist', () => {
    const script = parseScript('> Una cita textual\n\nSeguimos hablando.');
    expect(script.timeline).toBeNull();
    expect(script.blocks).toHaveLength(2);
    expect(script.blocks[0].cues).toEqual([]);
    expect(script.tokens.map((t) => t.normalized)).toEqual([
      'una',
      'cita',
      'textual',
      'seguimos',
      'hablando',
    ]);
  });

  it('parses explicit range headers with ##, ###, en-dash, and optional meta', () => {
    const script = parseScript(
      [
        '## [0:00-0:25] Apertura · A cámara',
        'Hola mundo aquí.',
        '',
        '### [0:25–0:45] Propuesta · Voz en off',
        'Seguimos con el ejemplo.',
      ].join('\n')
    );

    expect(script.timeline).not.toBeNull();
    expect(script.timeline?.totalDurationSec).toBe(45);
    expect(script.timeline?.sections).toEqual([
      {
        index: 0,
        title: 'Apertura',
        meta: 'A cámara',
        startSec: 0,
        endSec: 25,
        isEstimatedEnd: false,
        startBlockIndex: 0,
        endBlockIndex: 0,
        startWordIndex: 0,
        endWordIndex: 2,
        cues: [],
      },
      {
        index: 1,
        title: 'Propuesta',
        meta: 'Voz en off',
        startSec: 25,
        endSec: 45,
        isEstimatedEnd: false,
        startBlockIndex: 1,
        endBlockIndex: 1,
        startWordIndex: 3,
        endWordIndex: 6,
        cues: [],
      },
    ]);
    expect(script.blocks[0].sectionIndex).toBe(0);
    expect(script.blocks[1].sectionIndex).toBe(1);
  });

  it('defaults empty header title to Sección N', () => {
    const script = parseScript('## [0:10]\nHola.');
    expect(script.timeline?.sections[0].title).toBe('Sección 1');
    expect(script.timeline?.sections[0].meta).toBeNull();
  });

  it('derives endSec for start-only headers and estimates final section duration at 150 wpm', () => {
    expect(DEFAULT_READING_WPM).toBe(150);
    const twentyWords = Array.from({ length: 20 }, (_, i) => `palabra${i}`).join(' ');
    const script = parseScript(
      [
        '## [0:45] Demo 1',
        'Uno dos tres.',
        '',
        '## [1:10] Final',
        twentyWords,
      ].join('\n')
    );

    expect(script.timeline?.sections[0]).toMatchObject({
      startSec: 45,
      endSec: 70,
      isEstimatedEnd: false,
    });
    // 20 words / 150 wpm * 60 = 8 seconds
    expect(script.timeline?.sections[1]).toMatchObject({
      startSec: 70,
      endSec: 78,
      isEstimatedEnd: true,
    });
    expect(script.timeline?.totalDurationSec).toBe(78);
  });

  it('enforces a minimum 5-second estimate for very short final sections', () => {
    const script = parseScript('## [0:10] Cierre\nGracias.');
    expect(script.timeline?.sections[0]).toMatchObject({
      startSec: 10,
      endSec: 15,
      isEstimatedEnd: true,
    });
  });

  it('handles trailing marker-only sections by closing previous section and setting totalDurationSec', () => {
    const script = parseScript(
      [
        '## [0:00] Intro',
        'Uno dos.',
        '',
        '## [2:42] Placa final',
      ].join('\n')
    );

    expect(script.timeline?.totalDurationSec).toBe(162);
    expect(script.timeline?.sections[0]).toMatchObject({
      startSec: 0,
      endSec: 162,
      isEstimatedEnd: false,
      startBlockIndex: 0,
      endBlockIndex: 0,
      startWordIndex: 0,
      endWordIndex: 1,
    });
    expect(script.timeline?.sections[1]).toMatchObject({
      title: 'Placa final',
      startSec: 162,
      endSec: 162,
      isEstimatedEnd: false,
      startBlockIndex: null,
      endBlockIndex: null,
      startWordIndex: null,
      endWordIndex: null,
      cues: [],
    });
  });

  it('excludes > cues from tokens, splits mid-paragraph cues, and keeps orphan cues on section.cues', () => {
    const script = parseScript(
      [
        '## [0:00-0:20] Apertura',
        '> Placa superior: PROYECTO',
        'Primera frase aquí.',
        '> Salto a plano detalle',
        'Segunda frase aquí.',
        '',
        '## [0:20-0:30] Pausa visual',
        '> Entra captura M02',
      ].join('\n')
    );

    expect(script.tokens.map((t) => t.normalized)).toEqual([
      'primera',
      'frase',
      'aqui',
      'segunda',
      'frase',
      'aqui',
    ]);
    expect(script.blocks).toHaveLength(2);
    expect(script.blocks[0]).toMatchObject({
      sectionIndex: 0,
      cues: ['Placa superior: PROYECTO'],
      text: 'Primera frase aquí.',
    });
    expect(script.blocks[1]).toMatchObject({
      sectionIndex: 0,
      cues: ['Salto a plano detalle'],
      text: 'Segunda frase aquí.',
    });
    expect(script.timeline?.sections[1]).toMatchObject({
      startBlockIndex: null,
      cues: ['Entra captura M02'],
    });
  });

  it('preserves pre-header spoken text with sectionIndex null', () => {
    const script = parseScript(
      [
        'Texto previo al reloj.',
        '',
        '## [0:10-0:20] Inicio',
        'Primera línea cronometrada.',
      ].join('\n')
    );

    expect(script.blocks).toHaveLength(2);
    expect(script.blocks[0]).toMatchObject({
      index: 0,
      sectionIndex: null,
      startWordIndex: 0,
      endWordIndex: 3,
      text: 'Texto previo al reloj.',
    });
    expect(script.blocks[1]).toMatchObject({
      index: 1,
      sectionIndex: 0,
      startWordIndex: 4,
      endWordIndex: 6,
    });
  });

  it('ignores invalid timestamps and falls back cleanly on inverted or out-of-order ranges', () => {
    const onlyInvalid = parseScript('## [1:99] Malo\nHola.');
    expect(onlyInvalid.timeline).toBeNull();
    expect(onlyInvalid.tokens.map((t) => t.normalized)).toContain('malo');

    const mixed = parseScript(
      [
        '## [1:00-0:20] Invertido',
        'Uno dos.',
        '',
        '## [0:30] Desordenado',
        'Tres cuatro.',
      ].join('\n')
    );

    expect(mixed.timeline).not.toBeNull();
    for (const section of mixed.timeline!.sections) {
      expect(section.endSec).toBeGreaterThanOrEqual(section.startSec);
    }
    expect(mixed.timeline!.totalDurationSec).toBeGreaterThanOrEqual(60);
  });
});
