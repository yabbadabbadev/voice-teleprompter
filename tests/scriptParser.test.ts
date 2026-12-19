import { describe, it, expect } from 'vitest';
import { parseScript } from '../src/core/scriptParser';

describe('scriptParser', () => {
  it('splits plain text on blank lines into hook blocks with word indices', () => {
    const script = parseScript(
      '¿Sabías que 3 pasos bastan?\n\nAhora vamos a verlo en directo.'
    );
    expect(script.blocks).toHaveLength(2);
    expect(script.blocks[0]).toMatchObject({ index: 0, startWordIndex: 0, endWordIndex: 4 });
    expect(script.blocks[1]).toMatchObject({ index: 1, startWordIndex: 5, endWordIndex: 10 });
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
    expect(parseScript('   \n\n  ')).toEqual({ blocks: [], tokens: [] });
    expect(parseScript('')).toEqual({ blocks: [], tokens: [] });
  });

  it('skips punctuation-only tokens and empty blocks with CRLF', () => {
    const script = parseScript(
      'Primera línea — aquí.\r\n\r\n   \r\n\r\nSegunda\nlínea.'
    );
    expect(script.blocks).toHaveLength(2);
    expect(script.blocks[0]).toMatchObject({
      index: 0,
      startWordIndex: 0,
      endWordIndex: 2,
      text: 'Primera línea — aquí.',
    });
    expect(script.blocks[1]).toMatchObject({
      index: 1,
      startWordIndex: 3,
      endWordIndex: 4,
      text: 'Segunda\nlínea.',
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
});
