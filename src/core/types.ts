/**
 * A single tokenized word from the teleprompter script.
 */
export interface WordToken {
  index: number;
  blockIndex: number;
  wordInBlockIndex: number;
  raw: string;
  normalized: string;
  phonetic: string;
  isStopword: boolean;
}

/**
 * A contiguous hook-phrase paragraph block delimited by blank lines.
 */
export interface ScriptBlock {
  index: number;
  startWordIndex: number;
  endWordIndex: number;
  text: string;
  sectionIndex: number | null;
  cues: string[];
}

/**
 * A timed section header parsed from annotated Markdown (`## [MM:SS]` or `## [MM:SS-MM:SS]`).
 */
export interface ScriptSection {
  index: number;
  title: string;
  meta: string | null;
  startSec: number;
  endSec: number;
  isEstimatedEnd: boolean;
  startBlockIndex: number | null;
  endBlockIndex: number | null;
  startWordIndex: number | null;
  endWordIndex: number | null;
  cues: string[];
}

/**
 * Timeline metadata extracted from timed section headers in a script.
 */
export interface ScriptTimeline {
  totalDurationSec: number;
  sections: ScriptSection[];
}

/**
 * Parsed representation of a plain-text or annotated Markdown teleprompter script.
 */
export interface ParsedScript {
  blocks: ScriptBlock[];
  tokens: WordToken[];
  timeline: ScriptTimeline | null;
}

/**
 * Lifecycle states emitted by a SpeechProvider implementation.
 */
export type SpeechStatus =
  | 'idle'
  | 'listening'
  | 'reconnecting'
  | 'paused'
  | 'error'
  | 'unsupported';

/**
 * Incremental transcript snapshot emitted by a SpeechProvider.
 */
export interface TranscriptEvent {
  finalText: string;
  interimText: string;
  timestamp: number;
}

/**
 * Structured error payload emitted with SpeechStatus `'error'` or `'unsupported'`.
 */
export interface SpeechErrorEvent {
  code: string;
  message: string;
}

/**
 * Pluggable speech-to-text provider boundary.
 */
export interface SpeechProvider {
  start(): void;
  stop(): void;
  setLang(lang: string): void;
  onTranscript(cb: (e: TranscriptEvent) => void): () => void;
  onStatusChange(cb: (s: SpeechStatus, error?: SpeechErrorEvent) => void): () => void;
}

/**
 * Tuning parameters for the deterministic voice-alignment engine.
 */
export interface AlignmentConfig {
  windowAhead: number;
  longJumpThreshold: number;
  minScore: number;
  longJumpMinContentMatches: number;
  tailLength: number;
  allowBlockRestart: boolean;
}

/**
 * Output of a single alignment evaluation step.
 */
export interface AlignmentResult {
  cursorWordIndex: number;
  advanced: boolean;
  score: number;
  matchedCount: number;
  spokenTail: string[];
  candidateIndex: number | null;
}

/**
 * Persisted display and recognition settings for the teleprompter.
 */
export interface PrompterSettings {
  fontSizePx: number;
  columnWidthPx: number;
  lineHeight: number;
  readingZonePercent: number;
  mirror: boolean;
  autoScrollPxPerSec: number;
  lang: string;
}
