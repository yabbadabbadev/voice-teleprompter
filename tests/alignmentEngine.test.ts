import { describe, it, expect } from 'vitest';
import { parseScript } from '../src/core/scriptParser';
import {
  AlignmentEngine,
  DEFAULT_ALIGNMENT_CONFIG,
} from '../src/core/alignmentEngine';

const SAMPLE = [
  '¿Sabías que 3 segundos definen si la gente se queda viendo tu vídeo?',
  '',
  'Hoy vamos a probar un truco muy sencillo para grabar mirando a cámara.',
  '',
  'El secreto está en mantener frases cortas y un ritmo natural.',
].join('\n');

describe('AlignmentEngine', () => {
  it('exposes expected default config values', () => {
    expect(DEFAULT_ALIGNMENT_CONFIG).toEqual({
      windowAhead: 25,
      longJumpThreshold: 8,
      minScore: 0.65,
      longJumpMinContentMatches: 2,
      tailLength: 5,
      allowBlockRestart: false,
    });
  });

  it('advances smoothly on exact Spanish speech including numbers and phonetic variants', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    const r1 = engine.processTranscript({
      finalText: '',
      interimText: 'sabías que tres segundos definen',
      timestamp: 100,
    });
    expect(r1.advanced).toBe(true);
    expect(r1.cursorWordIndex).toBe(4);
  });

  it('handles skipped words and light paraphrasing within the forward window', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    engine.processTranscript({
      finalText: 'sabías que tres segundos definen',
      interimText: '',
      timestamp: 100,
    });
    const r2 = engine.processTranscript({
      finalText: 'sabías que tres segundos definen',
      interimText: 'gente queda viendo tu video',
      timestamp: 200,
    });
    expect(r2.advanced).toBe(true);
    expect(r2.cursorWordIndex).toBe(12);
  });

  it('holds cursor steady during off-script improvisation', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    engine.processTranscript({
      finalText: 'sabías que tres segundos definen',
      interimText: '',
      timestamp: 100,
    });
    const before = engine.getCursor();
    const rImprov = engine.processTranscript({
      finalText: 'sabías que tres segundos definen',
      interimText: 'bueno aquí me desvío un momento hablando del micrófono nuevo',
      timestamp: 200,
    });
    expect(rImprov.advanced).toBe(false);
    expect(engine.getCursor()).toBe(before);
  });

  it('does not double-advance when Chrome replays interim words as finalText', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    engine.processTranscript({
      finalText: '',
      interimText: 'sabías que tres segundos definen',
      timestamp: 100,
    });
    const afterInterim = engine.getCursor();
    const afterFinal = engine.processTranscript({
      finalText: 'sabías que tres segundos definen',
      interimText: '',
      timestamp: 200,
    });
    expect(afterFinal.cursorWordIndex).toBe(afterInterim);
  });

  it('does not jump forward on a single stray stopword', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    const r = engine.processTranscript({
      finalText: '',
      interimText: 'que de el para',
      timestamp: 100,
    });
    expect(r.advanced).toBe(false);
    expect(engine.getCursor()).toBe(0);
  });

  it('requires stronger evidence for long jumps (>8 words) and re-locks cleanly', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    // Single content word far ahead should not trigger a long jump
    const weak = engine.processTranscript({
      finalText: '',
      interimText: 'sencillo',
      timestamp: 100,
    });
    expect(weak.advanced).toBe(false);

    // Clear phrase ahead re-locks across the gap
    const strong = engine.processTranscript({
      finalText: '',
      interimText: 'truco muy sencillo para grabar',
      timestamp: 200,
    });
    expect(strong.advanced).toBe(true);
    expect(strong.cursorWordIndex).toBeGreaterThanOrEqual(19);
  });

  it('stays forward-only by default and supports restartCurrentBlock() and setCursor()', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    engine.setCursor(18);
    expect(engine.getCurrentBlockIndex()).toBe(1);

    // Repeating block 1 start should NOT jump backwards when allowBlockRestart is false
    const repeat = engine.processTranscript({
      finalText: '',
      interimText: 'hoy vamos a probar',
      timestamp: 100,
    });
    expect(repeat.cursorWordIndex).toBe(18);

    // Explicit restart moves to block 1 startWordIndex (13)
    expect(engine.restartCurrentBlock()).toBe(13);
    expect(engine.getCursor()).toBe(13);
  });

  it('ignores stale finalText prefix after setCursor or restartCurrentBlock', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    engine.processTranscript({
      finalText: 'hoy vamos a probar un truco muy sencillo para grabar',
      interimText: '',
      timestamp: 100,
    });
    expect(engine.getCursor()).toBeGreaterThanOrEqual(20);

    // Restart block 1 mid-session while provider still carries earlier finalText
    expect(engine.restartCurrentBlock()).toBe(13);
    const staleReplay = engine.processTranscript({
      finalText: 'hoy vamos a probar un truco muy sencillo para grabar',
      interimText: '',
      timestamp: 200,
    });
    expect(staleReplay.advanced).toBe(false);
    expect(engine.getCursor()).toBe(13);

    // New speech after restart advances from block 1 start
    const afterRestart = engine.processTranscript({
      finalText: 'hoy vamos a probar un truco muy sencillo para grabar',
      interimText: 'hoy vamos a probar un truco',
      timestamp: 300,
    });
    expect(afterRestart.advanced).toBe(true);
    expect(afterRestart.cursorWordIndex).toBe(18);
  });

  it('supports opt-in allowBlockRestart with strict threshold', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE), {
      allowBlockRestart: true,
    });
    engine.setCursor(22);
    expect(engine.getCurrentBlockIndex()).toBe(1);

    // Weak match (single word) should not jump backwards
    const weakBack = engine.processTranscript({
      finalText: '',
      interimText: 'probar',
      timestamp: 100,
    });
    expect(weakBack.advanced).toBe(false);
    expect(engine.getCursor()).toBe(22);

    // Strong match at start of current block should jump backwards
    const strongBack = engine.processTranscript({
      finalText: '',
      interimText: 'hoy vamos a probar un truco',
      timestamp: 200,
    });
    expect(strongBack.advanced).toBe(true);
    expect(strongBack.cursorWordIndex).toBe(18);
  });

  it('clamps setCursor bounds and handles empty scripts safely', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    engine.setCursor(-5);
    expect(engine.getCursor()).toBe(0);
    engine.setCursor(999);
    expect(engine.getCursor()).toBe(36);
    expect(engine.getCurrentBlockIndex()).toBe(2);

    const emptyEngine = new AlignmentEngine(parseScript(''));
    expect(emptyEngine.getCursor()).toBe(0);
    expect(emptyEngine.getCurrentBlockIndex()).toBe(0);
    expect(emptyEngine.restartCurrentBlock()).toBe(0);
    const r = emptyEngine.processTranscript({
      finalText: 'hola mundo',
      interimText: '',
      timestamp: 100,
    });
    expect(r.advanced).toBe(false);
    expect(r.cursorWordIndex).toBe(0);
  });

  it('confirms initial pending word 0 once and suppresses replay', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    const first = engine.processTranscript({
      finalText: '',
      interimText: 'sabías',
      timestamp: 100,
    });
    expect(first.advanced).toBe(true);
    expect(first.cursorWordIndex).toBe(0);

    const replay = engine.processTranscript({
      finalText: 'sabías',
      interimText: '',
      timestamp: 200,
    });
    expect(replay.advanced).toBe(false);
    expect(replay.cursorWordIndex).toBe(0);
  });

  it('confirms pending word after setCursor/restartCurrentBlock while ignoring stale finalText replay', () => {
    const engine = new AlignmentEngine(parseScript(SAMPLE));
    engine.processTranscript({
      finalText: 'hoy vamos a probar un truco muy sencillo para grabar',
      interimText: '',
      timestamp: 100,
    });

    expect(engine.restartCurrentBlock()).toBe(13);

    const stale = engine.processTranscript({
      finalText: 'hoy vamos a probar un truco muy sencillo para grabar',
      interimText: '',
      timestamp: 200,
    });
    expect(stale.advanced).toBe(false);
    expect(engine.getCursor()).toBe(13);

    const confirm = engine.processTranscript({
      finalText: 'hoy vamos a probar un truco muy sencillo para grabar',
      interimText: 'hoy',
      timestamp: 300,
    });
    expect(confirm.advanced).toBe(true);
    expect(confirm.cursorWordIndex).toBe(13);

    const repeat = engine.processTranscript({
      finalText: 'hoy vamos a probar un truco muy sencillo para grabar hoy',
      interimText: '',
      timestamp: 400,
    });
    expect(repeat.advanced).toBe(false);
    expect(repeat.cursorWordIndex).toBe(13);
  });

  it('does not confirm pending word 0 on a single stray stopword', () => {
    const engine = new AlignmentEngine(parseScript('El gato salta.'));
    const r = engine.processTranscript({
      finalText: '',
      interimText: 'el',
      timestamp: 100,
    });
    expect(r.advanced).toBe(false);
    expect(r.cursorWordIndex).toBe(0);
  });
});
