import type { ParsedScript, ScriptBlock, WordToken } from './types';
import {
  isSpanishStopword,
  normalizeSpanishToken,
  toPhoneticKey,
} from './spanishNormalizer';

/**
 * Parses a plain-text teleprompter script into blank-line-delimited hook blocks
 * and a flat list of normalized Spanish word tokens.
 */
export function parseScript(rawText: string): ParsedScript {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { blocks: [], tokens: [] };
  }

  const blocks: ScriptBlock[] = [];
  const tokens: WordToken[] = [];
  const rawBlocks = trimmed.split(/\r?\n\s*\r?\n/);

  for (const rawBlock of rawBlocks) {
    const blockText = rawBlock.trim();
    if (!blockText) {
      continue;
    }

    const blockIndex = blocks.length;
    const startWordIndex = tokens.length;
    let wordInBlockIndex = 0;

    for (const rawWord of blockText.split(/\s+/)) {
      const normalized = normalizeSpanishToken(rawWord);
      if (!normalized) {
        continue;
      }

      tokens.push({
        index: tokens.length,
        blockIndex,
        wordInBlockIndex,
        raw: rawWord,
        normalized,
        phonetic: toPhoneticKey(normalized),
        isStopword: isSpanishStopword(normalized),
      });
      wordInBlockIndex += 1;
    }

    if (wordInBlockIndex > 0) {
      blocks.push({
        index: blockIndex,
        startWordIndex,
        endWordIndex: tokens.length - 1,
        text: blockText,
      });
    }
  }

  return { blocks, tokens };
}
