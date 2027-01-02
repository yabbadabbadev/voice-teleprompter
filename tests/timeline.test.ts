import { describe, it, expect } from 'vitest';
import {
  PACE_TOLERANCE_SEC,
  computeTimelineState,
  formatTimestamp,
} from '../src/core/timeline';
import type { ScriptTimeline } from '../src/core/types';

function makeTimeline(): ScriptTimeline {
  return {
    totalDurationSec: 60,
    sections: [
      {
        index: 0,
        title: 'Intro',
        meta: 'A cámara',
        startSec: 0,
        endSec: 20,
        isEstimatedEnd: false,
        startBlockIndex: 0,
        endBlockIndex: 0,
        startWordIndex: 0,
        endWordIndex: 10,
        cues: [],
      },
      {
        index: 1,
        title: 'Demo',
        meta: 'Voz en off',
        startSec: 20,
        endSec: 60,
        isEstimatedEnd: false,
        startBlockIndex: 1,
        endBlockIndex: 1,
        startWordIndex: 11,
        endWordIndex: 20,
        cues: [],
      },
      {
        index: 2,
        title: 'Placa final',
        meta: null,
        startSec: 60,
        endSec: 60,
        isEstimatedEnd: false,
        startBlockIndex: null,
        endBlockIndex: null,
        startWordIndex: null,
        endWordIndex: null,
        cues: [],
      },
    ],
  };
}

describe('timeline helpers', () => {
  it('formats timestamps cleanly and clamps negative values', () => {
    expect(formatTimestamp(0)).toBe('0:00');
    expect(formatTimestamp(9)).toBe('0:09');
    expect(formatTimestamp(59.9)).toBe('0:59');
    expect(formatTimestamp(65)).toBe('1:05');
    expect(formatTimestamp(165)).toBe('2:45');
    expect(formatTimestamp(725)).toBe('12:05');
    expect(formatTimestamp(-5)).toBe('0:00');
  });

  it('computes on-pace state with aligned expected and actual progress on the time axis', () => {
    expect(PACE_TOLERANCE_SEC).toBe(3);
    const state = computeTimelineState(makeTimeline(), 10, 5);
    expect(state.expectedSecAtCurrentWord).toBeCloseTo(10, 5);
    expect(state.deltaSec).toBe(0);
    expect(state.paceStatus).toBe('on-pace');
    expect(state.expectedSectionIndex).toBe(0);
    expect(state.actualSectionIndex).toBe(0);
    expect(state.actualProgress).toBeCloseTo(state.expectedProgress, 5);
    expect(state.expectedProgress).toBeCloseTo(10 / 60, 5);
  });

  it('respects ±3s tolerance boundaries for ahead and behind pace', () => {
    const timeline = makeTimeline();

    const exactAheadEdge = computeTimelineState(timeline, 7, 5); // expected 10 -> +3
    expect(exactAheadEdge.deltaSec).toBe(3);
    expect(exactAheadEdge.paceStatus).toBe('on-pace');

    const ahead = computeTimelineState(timeline, 6, 5); // expected 10 -> +4
    expect(ahead.deltaSec).toBe(4);
    expect(ahead.paceStatus).toBe('ahead');

    const exactBehindEdge = computeTimelineState(timeline, 13, 5); // expected 10 -> -3
    expect(exactBehindEdge.deltaSec).toBe(-3);
    expect(exactBehindEdge.paceStatus).toBe('on-pace');

    const behind = computeTimelineState(timeline, 14, 5); // expected 10 -> -4
    expect(behind.deltaSec).toBe(-4);
    expect(behind.paceStatus).toBe('behind');
  });

  it('clamps expectedProgress at 1 on overrun and keeps elapsedSec counting up', () => {
    const state = computeTimelineState(makeTimeline(), 70, 20);
    expect(state.elapsedSec).toBe(70);
    expect(state.expectedProgress).toBe(1);
    expect(state.actualProgress).toBe(1);
    expect(state.deltaSec).toBe(-10);
    expect(state.paceStatus).toBe('behind');
    expect(state.expectedSectionIndex).toBe(2);
    expect(state.actualSectionIndex).toBe(1);
  });

  it('returns null pace metrics while reading pre-header text', () => {
    const timeline: ScriptTimeline = {
      totalDurationSec: 30,
      sections: [
        {
          index: 0,
          title: 'Inicio',
          meta: null,
          startSec: 10,
          endSec: 30,
          isEstimatedEnd: false,
          startBlockIndex: 1,
          endBlockIndex: 1,
          startWordIndex: 5,
          endWordIndex: 14,
          cues: [],
        },
      ],
    };

    const state = computeTimelineState(timeline, 4, 2);
    expect(state.actualSectionIndex).toBeNull();
    expect(state.expectedSecAtCurrentWord).toBeNull();
    expect(state.actualProgress).toBe(0);
    expect(state.deltaSec).toBeNull();
    expect(state.paceStatus).toBeNull();
    expect(state.expectedProgress).toBeCloseTo(4 / 30, 5);
  });

  it('avoids NaN on zero-duration, marker-only, and out-of-order timelines', () => {
    const zeroDuration: ScriptTimeline = {
      totalDurationSec: 0,
      sections: [
        {
          index: 0,
          title: 'Marker',
          meta: null,
          startSec: 0,
          endSec: 0,
          isEstimatedEnd: false,
          startBlockIndex: null,
          endBlockIndex: null,
          startWordIndex: null,
          endWordIndex: null,
          cues: [],
        },
      ],
    };

    const zeroState = computeTimelineState(zeroDuration, 5, 0);
    expect(zeroState.expectedProgress).toBe(0);
    expect(zeroState.actualProgress).toBe(0);
    expect(Number.isNaN(zeroState.expectedProgress)).toBe(false);
    expect(Number.isNaN(zeroState.actualProgress)).toBe(false);

    const outOfOrder: ScriptTimeline = {
      totalDurationSec: 60,
      sections: [
        {
          index: 0,
          title: 'Later',
          meta: null,
          startSec: 60,
          endSec: 60,
          isEstimatedEnd: false,
          startBlockIndex: 0,
          endBlockIndex: 0,
          startWordIndex: 0,
          endWordIndex: 2,
          cues: [],
        },
        {
          index: 1,
          title: 'Earlier',
          meta: null,
          startSec: 30,
          endSec: 45,
          isEstimatedEnd: false,
          startBlockIndex: 1,
          endBlockIndex: 1,
          startWordIndex: 3,
          endWordIndex: 5,
          cues: [],
        },
      ],
    };

    const oooState = computeTimelineState(outOfOrder, 35, 4);
    expect(oooState.expectedSectionIndex).toBe(1);
    expect(Number.isNaN(oooState.actualProgress)).toBe(false);
    expect(oooState.actualProgress).toBeCloseTo(37.5 / 60, 5);
  });
});
