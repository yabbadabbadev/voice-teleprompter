import type {
  ParsedScript,
  ScriptBlock,
  ScriptSection,
  WordToken,
} from './types';
import {
  isSpanishStopword,
  normalizeSpanishToken,
  toPhoneticKey,
} from './spanishNormalizer';

export const DEFAULT_READING_WPM = 150;
const MIN_ESTIMATED_SECTION_SEC = 5;
const SECTION_HEADER_PATTERN =
  /^#{2,3}\s*\[(\d{1,2}:\d{2})(?:\s*[-–]\s*(\d{1,2}:\d{2}))?\]\s*(.*)$/;

interface ParsedHeader {
  startSec: number;
  explicitEndSec: number | null;
  title: string;
  meta: string | null;
}

interface DraftSection {
  index: number;
  title: string;
  meta: string | null;
  startSec: number;
  explicitEndSec: number | null;
  startBlockIndex: number | null;
  endBlockIndex: number | null;
  startWordIndex: number | null;
  endWordIndex: number | null;
  cues: string[];
}

function parseTimestampSec(value: string): number | null {
  const parts = value.split(':');
  if (parts.length !== 2) {
    return null;
  }
  const minutes = Number(parts[0]);
  const seconds = Number(parts[1]);
  if (
    !Number.isInteger(minutes) ||
    !Number.isInteger(seconds) ||
    minutes < 0 ||
    seconds < 0 ||
    seconds >= 60
  ) {
    return null;
  }
  return minutes * 60 + seconds;
}

function parseSectionHeader(line: string, nextSectionNumber: number): ParsedHeader | null {
  const match = SECTION_HEADER_PATTERN.exec(line.trim());
  if (!match) {
    return null;
  }

  const startSec = parseTimestampSec(match[1]);
  if (startSec === null) {
    return null;
  }

  let explicitEndSec: number | null = null;
  if (match[2] !== undefined) {
    const parsedEnd = parseTimestampSec(match[2]);
    if (parsedEnd === null) {
      return null;
    }
    explicitEndSec = parsedEnd > startSec ? parsedEnd : null;
  }

  const remainder = match[3].trim();
  if (!remainder) {
    return {
      startSec,
      explicitEndSec,
      title: `Sección ${nextSectionNumber}`,
      meta: null,
    };
  }

  const dotIndex = remainder.indexOf('·');
  if (dotIndex === -1) {
    return {
      startSec,
      explicitEndSec,
      title: remainder,
      meta: null,
    };
  }

  const rawTitle = remainder.slice(0, dotIndex).trim();
  const rawMeta = remainder.slice(dotIndex + 1).trim();
  return {
    startSec,
    explicitEndSec,
    title: rawTitle || `Sección ${nextSectionNumber}`,
    meta: rawMeta || null,
  };
}

function appendSpokenBlock(
  blocks: ScriptBlock[],
  tokens: WordToken[],
  blockText: string,
  sectionIndex: number | null,
  cues: string[]
): ScriptBlock | null {
  const trimmedBlock = blockText.trim();
  if (!trimmedBlock) {
    return null;
  }

  const blockIndex = blocks.length;
  const startWordIndex = tokens.length;
  let wordInBlockIndex = 0;

  for (const rawWord of trimmedBlock.split(/\s+/)) {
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

  if (wordInBlockIndex === 0) {
    return null;
  }

  const block: ScriptBlock = {
    index: blockIndex,
    startWordIndex,
    endWordIndex: tokens.length - 1,
    text: trimmedBlock,
    sectionIndex,
    cues,
  };
  blocks.push(block);
  return block;
}

function parsePlainScript(trimmed: string): ParsedScript {
  const blocks: ScriptBlock[] = [];
  const tokens: WordToken[] = [];
  const rawBlocks = trimmed.split(/\r?\n\s*\r?\n/);

  for (const rawBlock of rawBlocks) {
    appendSpokenBlock(blocks, tokens, rawBlock, null, []);
  }

  return { blocks, tokens, timeline: null };
}

function resolveSections(drafts: DraftSection[]): {
  sections: ScriptSection[];
  totalDurationSec: number;
} {
  const sections: ScriptSection[] = [];
  let totalDurationSec = 0;

  for (let i = 0; i < drafts.length; i += 1) {
    const draft = drafts[i];
    const next = drafts[i + 1];
    let endSec: number;
    let isEstimatedEnd = false;

    if (draft.explicitEndSec !== null && draft.explicitEndSec > draft.startSec) {
      endSec = draft.explicitEndSec;
    } else if (next && next.startSec > draft.startSec) {
      endSec = next.startSec;
    } else if (draft.startWordIndex === null || draft.endWordIndex === null) {
      endSec = draft.startSec;
    } else {
      const wordCount = draft.endWordIndex - draft.startWordIndex + 1;
      const estimatedDuration = Math.max(
        MIN_ESTIMATED_SECTION_SEC,
        Math.ceil((wordCount / DEFAULT_READING_WPM) * 60)
      );
      endSec = draft.startSec + estimatedDuration;
      isEstimatedEnd = true;
    }

    if (draft.startSec > totalDurationSec) {
      totalDurationSec = draft.startSec;
    }
    if (endSec > totalDurationSec) {
      totalDurationSec = endSec;
    }

    sections.push({
      index: draft.index,
      title: draft.title,
      meta: draft.meta,
      startSec: draft.startSec,
      endSec,
      isEstimatedEnd,
      startBlockIndex: draft.startBlockIndex,
      endBlockIndex: draft.endBlockIndex,
      startWordIndex: draft.startWordIndex,
      endWordIndex: draft.endWordIndex,
      cues: draft.cues,
    });
  }

  return { sections, totalDurationSec };
}

/**
 * Parses a plain-text or annotated Markdown teleprompter script into hook blocks,
 * normalized Spanish word tokens, and an optional timeline layer.
 */
export function parseScript(rawText: string): ParsedScript {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { blocks: [], tokens: [], timeline: null };
  }

  const lines = rawText.split(/\r?\n/);
  const hasTimedHeaders = lines.some(
    (line) => parseSectionHeader(line, 1) !== null
  );
  if (!hasTimedHeaders) {
    return parsePlainScript(trimmed);
  }

  const blocks: ScriptBlock[] = [];
  const tokens: WordToken[] = [];
  const draftSections: DraftSection[] = [];

  let currentSection: DraftSection | null = null;
  let pendingLines: string[] = [];
  let pendingCues: string[] = [];

  const flushPendingBlock = () => {
    if (pendingLines.length === 0) {
      return;
    }
    const blockText = pendingLines.join('\n');
    pendingLines = [];

    const created = appendSpokenBlock(
      blocks,
      tokens,
      blockText,
      currentSection ? currentSection.index : null,
      pendingCues
    );
    if (!created) {
      return;
    }
    pendingCues = [];

    if (currentSection) {
      if (currentSection.startBlockIndex === null) {
        currentSection.startBlockIndex = created.index;
        currentSection.startWordIndex = created.startWordIndex;
      }
      currentSection.endBlockIndex = created.index;
      currentSection.endWordIndex = created.endWordIndex;
    }
  };

  for (const line of lines) {
    const trimmedLine = line.trim();

    if (trimmedLine === '') {
      flushPendingBlock();
      continue;
    }

    const header = parseSectionHeader(line, draftSections.length + 1);
    if (header) {
      flushPendingBlock();
      if (currentSection && pendingCues.length > 0) {
        currentSection.cues.push(...pendingCues);
        pendingCues = [];
      }

      const nextSection: DraftSection = {
        index: draftSections.length,
        title: header.title,
        meta: header.meta,
        startSec: header.startSec,
        explicitEndSec: header.explicitEndSec,
        startBlockIndex: null,
        endBlockIndex: null,
        startWordIndex: null,
        endWordIndex: null,
        cues: [],
      };
      draftSections.push(nextSection);
      currentSection = nextSection;
      continue;
    }

    if (trimmedLine.startsWith('>')) {
      flushPendingBlock();
      const cueText = trimmedLine.replace(/^>\s?/, '').trim();
      if (cueText) {
        pendingCues.push(cueText);
      }
      continue;
    }

    pendingLines.push(trimmedLine);
  }

  flushPendingBlock();
  if (currentSection && pendingCues.length > 0) {
    currentSection.cues.push(...pendingCues);
    pendingCues = [];
  }

  const { sections, totalDurationSec } = resolveSections(draftSections);
  return {
    blocks,
    tokens,
    timeline: {
      totalDurationSec,
      sections,
    },
  };
}
