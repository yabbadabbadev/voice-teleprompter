import type { ScriptSection, ScriptTimeline } from './types';

export const PACE_TOLERANCE_SEC = 3;

export type PaceStatus = 'on-pace' | 'ahead' | 'behind';

export interface TimelineState {
  elapsedSec: number;
  totalDurationSec: number;
  expectedProgress: number;
  actualProgress: number;
  expectedSectionIndex: number;
  actualSectionIndex: number | null;
  expectedSecAtCurrentWord: number | null;
  deltaSec: number | null;
  paceStatus: PaceStatus | null;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
}

/**
 * Formats seconds as M:SS (or MM:SS), clamping negative values to 0:00.
 */
export function formatTimestamp(seconds: number): string {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function findExpectedSectionIndex(
  sections: ReadonlyArray<ScriptSection>,
  elapsedSec: number
): number {
  if (sections.length === 0) {
    return 0;
  }

  let bestAtOrBefore: ScriptSection | null = null;
  let earliest: ScriptSection = sections[0];

  for (const section of sections) {
    if (section.startSec < earliest.startSec) {
      earliest = section;
    }
    if (section.startSec <= elapsedSec) {
      if (
        !bestAtOrBefore ||
        section.startSec >= bestAtOrBefore.startSec
      ) {
        bestAtOrBefore = section;
      }
    }
  }

  return bestAtOrBefore ? bestAtOrBefore.index : earliest.index;
}

function findActualSection(
  sections: ReadonlyArray<ScriptSection>,
  currentWordIndex: number
): ScriptSection | null {
  let firstSpoken: ScriptSection | null = null;
  let nearestPrior: ScriptSection | null = null;

  for (const section of sections) {
    if (section.startWordIndex === null || section.endWordIndex === null) {
      continue;
    }

    if (!firstSpoken || section.startWordIndex < firstSpoken.startWordIndex!) {
      firstSpoken = section;
    }

    if (
      currentWordIndex >= section.startWordIndex &&
      currentWordIndex <= section.endWordIndex
    ) {
      return section;
    }

    if (section.endWordIndex < currentWordIndex) {
      if (!nearestPrior || section.endWordIndex > nearestPrior.endWordIndex!) {
        nearestPrior = section;
      }
    }
  }

  if (!firstSpoken || currentWordIndex < firstSpoken.startWordIndex!) {
    return null;
  }

  return nearestPrior;
}

/**
 * Projects both elapsed recording time and current spoken word index onto
 * the same timeline time axis so pacing markers stay aligned.
 */
export function computeTimelineState(
  timeline: ScriptTimeline,
  elapsedSec: number,
  currentWordIndex: number
): TimelineState {
  const safeElapsed = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const totalDurationSec = Math.max(0, timeline.totalDurationSec);
  const expectedProgress =
    totalDurationSec > 0 ? clamp01(safeElapsed / totalDurationSec) : 0;
  const expectedSectionIndex = findExpectedSectionIndex(
    timeline.sections,
    safeElapsed
  );

  const actualSection = findActualSection(timeline.sections, currentWordIndex);
  if (
    !actualSection ||
    actualSection.startWordIndex === null ||
    actualSection.endWordIndex === null
  ) {
    return {
      elapsedSec: safeElapsed,
      totalDurationSec,
      expectedProgress,
      actualProgress: 0,
      expectedSectionIndex,
      actualSectionIndex: null,
      expectedSecAtCurrentWord: null,
      deltaSec: null,
      paceStatus: null,
    };
  }

  const wordCount = actualSection.endWordIndex - actualSection.startWordIndex + 1;
  const clampedWord = Math.max(
    actualSection.startWordIndex,
    Math.min(actualSection.endWordIndex, currentWordIndex)
  );
  const ratio =
    wordCount <= 1
      ? 0
      : (clampedWord - actualSection.startWordIndex) / (wordCount - 1);
  const sectionDuration = Math.max(0, actualSection.endSec - actualSection.startSec);
  const expectedSecAtCurrentWord = actualSection.startSec + ratio * sectionDuration;
  const actualProgress =
    totalDurationSec > 0 ? clamp01(expectedSecAtCurrentWord / totalDurationSec) : 0;
  const deltaSec = Math.round(expectedSecAtCurrentWord - safeElapsed);

  let paceStatus: PaceStatus = 'on-pace';
  if (Math.abs(deltaSec) > PACE_TOLERANCE_SEC) {
    paceStatus = deltaSec > 0 ? 'ahead' : 'behind';
  }

  return {
    elapsedSec: safeElapsed,
    totalDurationSec,
    expectedProgress,
    actualProgress,
    expectedSectionIndex,
    actualSectionIndex: actualSection.index,
    expectedSecAtCurrentWord,
    deltaSec,
    paceStatus,
  };
}
