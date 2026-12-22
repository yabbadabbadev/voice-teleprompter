import type {
  AlignmentConfig,
  AlignmentResult,
  ParsedScript,
  TranscriptEvent,
  WordToken,
} from './types';
import {
  isSpanishStopword,
  normalizedLevenshtein,
  tokenizeSpanishText,
  toPhoneticKey,
} from './spanishNormalizer';

export const DEFAULT_ALIGNMENT_CONFIG: AlignmentConfig = {
  windowAhead: 25,
  longJumpThreshold: 8,
  minScore: 0.65,
  longJumpMinContentMatches: 2,
  tailLength: 5,
  allowBlockRestart: false,
};

const STOPWORD_WEIGHT = 0.25;
const CONTENT_WORD_WEIGHT = 1.0;
const MAX_FUZZY_DISTANCE = 0.25;
const DISTANCE_PENALTY_PER_WORD = 0.008;
const MAX_SCRIPT_SKIPS = 2;
const BLOCK_RESTART_SCORE_BOOST = 0.15;

interface SpokenToken {
  normalized: string;
  phonetic: string;
  isStopword: boolean;
  weight: number;
}

interface AlignmentCell {
  matchedWeight: number;
  matchedCount: number;
  matchedContentCount: number;
}

interface CandidateMatch {
  endIdx: number;
  score: number;
  matchedCount: number;
  matchedContentCount: number;
}

function tokenSimilarity(spoken: SpokenToken, target: WordToken): number {
  if (
    spoken.normalized === target.normalized ||
    (spoken.phonetic.length > 0 && spoken.phonetic === target.phonetic)
  ) {
    return 1;
  }

  const dist = Math.min(
    normalizedLevenshtein(spoken.normalized, target.normalized),
    normalizedLevenshtein(spoken.phonetic, target.phonetic)
  );

  return dist <= MAX_FUZZY_DISTANCE ? 1 - dist : 0;
}

function isBetterCell(candidate: AlignmentCell, current: AlignmentCell): boolean {
  if (candidate.matchedWeight !== current.matchedWeight) {
    return candidate.matchedWeight > current.matchedWeight;
  }
  if (candidate.matchedContentCount !== current.matchedContentCount) {
    return candidate.matchedContentCount > current.matchedContentCount;
  }
  return candidate.matchedCount > current.matchedCount;
}

function startsWithTokens(tokens: string[], prefix: string[]): boolean {
  if (prefix.length === 0 || tokens.length < prefix.length) {
    return false;
  }
  for (let i = 0; i < prefix.length; i += 1) {
    if (tokens[i] !== prefix[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Pure, deterministic real-time Spanish fuzzy alignment engine.
 * Tracks the speaker's position in a ParsedScript from incremental STT transcripts.
 */
export class AlignmentEngine {
  private readonly script: ParsedScript;
  private readonly config: AlignmentConfig;
  private cursorWordIndex = 0;
  private pendingCurrentWord = true;
  private lastProcessedTranscript = '';
  private lastFinalTokens: string[] = [];
  private ignoredFinalTokens: string[] = [];

  constructor(script: ParsedScript, config?: Partial<AlignmentConfig>) {
    this.script = script;
    this.config = {
      ...DEFAULT_ALIGNMENT_CONFIG,
      ...config,
    };
  }

  getCursor(): number {
    return this.cursorWordIndex;
  }

  getCurrentBlockIndex(): number {
    if (this.script.tokens.length === 0) {
      return 0;
    }
    return this.script.tokens[this.cursorWordIndex].blockIndex;
  }

  setCursor(wordIndex: number): void {
    if (this.script.tokens.length === 0) {
      this.cursorWordIndex = 0;
    } else {
      const clamped = Math.max(
        0,
        Math.min(this.script.tokens.length - 1, Math.trunc(wordIndex))
      );
      this.cursorWordIndex = clamped;
    }
    this.pendingCurrentWord = true;
    this.ignoredFinalTokens = [...this.lastFinalTokens];
    this.lastProcessedTranscript = '';
  }

  restartCurrentBlock(): number {
    if (this.script.blocks.length === 0 || this.script.tokens.length === 0) {
      this.setCursor(0);
      return 0;
    }
    const block = this.script.blocks[this.getCurrentBlockIndex()];
    this.setCursor(block.startWordIndex);
    return this.cursorWordIndex;
  }

  processTranscript(event: TranscriptEvent): AlignmentResult {
    const finalTokens = tokenizeSpanishText(event.finalText);
    const interimTokens = tokenizeSpanishText(event.interimText);
    this.lastFinalTokens = finalTokens;

    if (this.script.tokens.length === 0) {
      return {
        cursorWordIndex: 0,
        advanced: false,
        score: 0,
        matchedCount: 0,
        spokenTail: [],
        candidateIndex: null,
      };
    }

    let activeFinalTokens: string[];
    if (this.ignoredFinalTokens.length > 0) {
      if (startsWithTokens(finalTokens, this.ignoredFinalTokens)) {
        activeFinalTokens = finalTokens.slice(this.ignoredFinalTokens.length);
      } else {
        // Provider restarted or revised earlier final text; clear stale prefix guard.
        this.ignoredFinalTokens = [];
        activeFinalTokens = finalTokens;
      }
    } else {
      activeFinalTokens = finalTokens;
    }

    const activeTokens = [...activeFinalTokens, ...interimTokens];
    const spokenTail = activeTokens.slice(-this.config.tailLength);
    const activeTranscriptKey = activeTokens.join(' ');

    if (
      spokenTail.length === 0 ||
      activeTranscriptKey === this.lastProcessedTranscript
    ) {
      return {
        cursorWordIndex: this.cursorWordIndex,
        advanced: false,
        score: 0,
        matchedCount: 0,
        spokenTail,
        candidateIndex: null,
      };
    }

    this.lastProcessedTranscript = activeTranscriptKey;

    const spoken: SpokenToken[] = spokenTail.map((normalized) => {
      const isStopword = isSpanishStopword(normalized);
      return {
        normalized,
        phonetic: toPhoneticKey(normalized),
        isStopword,
        weight: isStopword ? STOPWORD_WEIGHT : CONTENT_WORD_WEIGHT,
      };
    });

    const totalSpokenWeight = spoken.reduce((sum, token) => sum + token.weight, 0);
    if (totalSpokenWeight === 0) {
      return {
        cursorWordIndex: this.cursorWordIndex,
        advanced: false,
        score: 0,
        matchedCount: 0,
        spokenTail,
        candidateIndex: null,
      };
    }

    const bestForward = this.findBestForwardCandidate(spoken, totalSpokenWeight);
    const bestBackward = this.config.allowBlockRestart
      ? this.findBestBackwardCandidate(spoken, totalSpokenWeight)
      : null;

    if (
      bestForward &&
      (bestForward.endIdx > this.cursorWordIndex ||
        (bestForward.endIdx === this.cursorWordIndex &&
          this.pendingCurrentWord)) &&
      bestForward.score >= this.config.minScore
    ) {
      this.cursorWordIndex = bestForward.endIdx;
      this.pendingCurrentWord = false;
      return {
        cursorWordIndex: this.cursorWordIndex,
        advanced: true,
        score: bestForward.score,
        matchedCount: bestForward.matchedCount,
        spokenTail,
        candidateIndex: bestForward.endIdx,
      };
    }

    const backwardThreshold = Math.min(
      1,
      this.config.minScore + BLOCK_RESTART_SCORE_BOOST
    );
    if (
      bestBackward &&
      bestBackward.endIdx < this.cursorWordIndex &&
      bestBackward.score >= backwardThreshold
    ) {
      this.cursorWordIndex = bestBackward.endIdx;
      this.pendingCurrentWord = false;
      return {
        cursorWordIndex: this.cursorWordIndex,
        advanced: true,
        score: bestBackward.score,
        matchedCount: bestBackward.matchedCount,
        spokenTail,
        candidateIndex: bestBackward.endIdx,
      };
    }

    const bestCandidate = bestForward ?? bestBackward;
    return {
      cursorWordIndex: this.cursorWordIndex,
      advanced: false,
      score: bestCandidate ? bestCandidate.score : 0,
      matchedCount: bestCandidate ? bestCandidate.matchedCount : 0,
      spokenTail,
      candidateIndex: bestCandidate ? bestCandidate.endIdx : null,
    };
  }

  private findBestForwardCandidate(
    spoken: SpokenToken[],
    totalSpokenWeight: number
  ): CandidateMatch | null {
    const maxEndIdx = Math.min(
      this.script.tokens.length - 1,
      this.cursorWordIndex + this.config.windowAhead
    );

    let best: CandidateMatch | null = null;

    for (let endIdx = this.cursorWordIndex; endIdx <= maxEndIdx; endIdx += 1) {
      const distance = endIdx - this.cursorWordIndex;
      const candidate = this.scoreCandidate(
        spoken,
        totalSpokenWeight,
        endIdx,
        distance
      );
      if (!candidate) {
        continue;
      }

      const requiredContentMatches =
        distance > this.config.longJumpThreshold
          ? this.config.longJumpMinContentMatches
          : 1;
      if (candidate.matchedContentCount < requiredContentMatches) {
        continue;
      }

      if (!best || candidate.score > best.score) {
        best = candidate;
      }
    }

    return best;
  }

  private findBestBackwardCandidate(
    spoken: SpokenToken[],
    totalSpokenWeight: number
  ): CandidateMatch | null {
    const currentBlock = this.script.blocks[this.getCurrentBlockIndex()];
    if (!currentBlock || this.cursorWordIndex <= currentBlock.startWordIndex) {
      return null;
    }

    const requiredContentMatches = Math.max(
      2,
      this.config.longJumpMinContentMatches
    );
    let best: CandidateMatch | null = null;

    for (
      let endIdx = currentBlock.startWordIndex;
      endIdx < this.cursorWordIndex;
      endIdx += 1
    ) {
      const distanceFromBlockStart = endIdx - currentBlock.startWordIndex;
      const candidate = this.scoreCandidate(
        spoken,
        totalSpokenWeight,
        endIdx,
        distanceFromBlockStart
      );
      if (!candidate || candidate.matchedContentCount < requiredContentMatches) {
        continue;
      }

      if (!best || candidate.score > best.score) {
        best = candidate;
      }
    }

    return best;
  }

  private scoreCandidate(
    spoken: SpokenToken[],
    totalSpokenWeight: number,
    endIdx: number,
    distance: number
  ): CandidateMatch | null {
    const m = spoken.length;
    const sliceStart = Math.max(0, endIdx - (m + MAX_SCRIPT_SKIPS) + 1);
    const slice = this.script.tokens.slice(sliceStart, endIdx + 1);
    const n = slice.length;

    const endToken = slice[n - 1];
    const lastSim = tokenSimilarity(spoken[m - 1], endToken);
    const prevSim = m >= 2 ? tokenSimilarity(spoken[m - 2], endToken) : 0;

    // Candidate endIdx must actively match the trailing spoken word (or the word right before a trailing filler).
    if (lastSim === 0 && prevSim === 0) {
      return null;
    }

    const dp: AlignmentCell[][] = Array.from({ length: m + 1 }, () =>
      Array.from({ length: n + 1 }, () => ({
        matchedWeight: 0,
        matchedCount: 0,
        matchedContentCount: 0,
      }))
    );

    for (let i = 1; i <= m; i += 1) {
      const sToken = spoken[i - 1];
      for (let j = 1; j <= n; j += 1) {
        const tToken = slice[j - 1];
        let bestCell = dp[i - 1][j];
        if (isBetterCell(dp[i][j - 1], bestCell)) {
          bestCell = dp[i][j - 1];
        }

        const sim = tokenSimilarity(sToken, tToken);
        if (sim > 0) {
          const prev = dp[i - 1][j - 1];
          const isContentMatch = !sToken.isStopword && !tToken.isStopword;
          const matchCell: AlignmentCell = {
            matchedWeight: prev.matchedWeight + sToken.weight * sim,
            matchedCount: prev.matchedCount + 1,
            matchedContentCount:
              prev.matchedContentCount + (isContentMatch ? 1 : 0),
          };
          if (isBetterCell(matchCell, bestCell)) {
            bestCell = matchCell;
          }
        }

        dp[i][j] = bestCell;
      }
    }

    let finalCell: AlignmentCell | null = null;
    const endSpokenIndices = lastSim > 0 ? [m - 1] : [m - 2];
    if (lastSim > 0 && prevSim > 0) {
      endSpokenIndices.push(m - 2);
    }

    for (const spokenIdx of endSpokenIndices) {
      const sToken = spoken[spokenIdx];
      const sim = spokenIdx === m - 1 ? lastSim : prevSim;
      if (sim <= 0) {
        continue;
      }
      const prev = dp[spokenIdx][n - 1];
      const isContentMatch = !sToken.isStopword && !endToken.isStopword;
      const cell: AlignmentCell = {
        matchedWeight: prev.matchedWeight + sToken.weight * sim,
        matchedCount: prev.matchedCount + 1,
        matchedContentCount:
          prev.matchedContentCount + (isContentMatch ? 1 : 0),
      };
      if (!finalCell || isBetterCell(cell, finalCell)) {
        finalCell = cell;
      }
    }

    if (!finalCell || finalCell.matchedCount === 0) {
      return null;
    }

    const rawScore = finalCell.matchedWeight / totalSpokenWeight;
    const score = Math.max(0, rawScore - distance * DISTANCE_PENALTY_PER_WORD);

    return {
      endIdx,
      score,
      matchedCount: finalCell.matchedCount,
      matchedContentCount: finalCell.matchedContentCount,
    };
  }
}
