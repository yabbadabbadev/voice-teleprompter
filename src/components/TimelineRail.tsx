import type { ScriptTimeline } from '../core/types';
import { formatTimestamp } from '../core/timeline';
import type { TimelineState } from '../core/timeline';

export interface TimelineRailProps {
  timeline: ScriptTimeline;
  state: TimelineState;
  onSelectSection: (sectionIndex: number) => void;
}

function toPercent(seconds: number, totalDurationSec: number): number {
  if (totalDurationSec <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, (seconds / totalDurationSec) * 100));
}

/**
 * Vertical proportional pacing rail showing section timestamps, the expected
 * clock marker, and the speaker's actual time-mapped voice position.
 */
export function TimelineRail({
  timeline,
  state,
  onSelectSection,
}: TimelineRailProps) {
  const { totalDurationSec, sections } = timeline;
  const lastSection = sections.length > 0 ? sections[sections.length - 1] : null;
  const showTrailingEndLabel =
    lastSection !== null &&
    totalDurationSec > 0 &&
    lastSection.endSec > lastSection.startSec &&
    toPercent(lastSection.startSec, totalDurationSec) < 92;

  return (
    <aside
      className="timeline-rail"
      data-testid="timeline-rail"
      aria-label="Línea de tiempo del guion"
    >
      <div className="timeline-track">
        {sections.map((section) => {
          const topPct = toPercent(section.startSec, totalDurationSec);
          const startLabel = formatTimestamp(section.startSec);
          const rangeLabel =
            section.endSec > section.startSec
              ? `${startLabel}–${formatTimestamp(section.endSec)}`
              : startLabel;
          const isExpected = state.expectedSectionIndex === section.index;
          const isActual = state.actualSectionIndex === section.index;

          return (
            <button
              key={section.index}
              type="button"
              className="timeline-tick"
              data-testid={`timeline-tick-${section.index}`}
              data-active-expected={isExpected ? 'true' : 'false'}
              data-active-actual={isActual ? 'true' : 'false'}
              style={{ top: `${topPct}%` }}
              onClick={() => onSelectSection(section.index)}
              title={`${rangeLabel} · ${section.title}`}
              aria-label={`Ir a ${section.title} (${startLabel})`}
            >
              <span className="timeline-tick-dot" aria-hidden="true" />
              <span className="timeline-tick-label">{startLabel}</span>
            </button>
          );
        })}

        {showTrailingEndLabel && (
          <span
            className="timeline-end-label"
            style={{ top: '100%' }}
            aria-hidden="true"
          >
            {formatTimestamp(totalDurationSec)}
          </span>
        )}

        <span
          className="timeline-marker timeline-marker-expected"
          data-testid="timeline-expected-marker"
          data-pace={state.paceStatus ?? 'neutral'}
          style={{ top: `${state.expectedProgress * 100}%` }}
          aria-hidden="true"
        />

        {state.expectedSecAtCurrentWord !== null && (
          <span
            className="timeline-marker timeline-marker-actual"
            data-testid="timeline-actual-marker"
            style={{ top: `${state.actualProgress * 100}%` }}
            aria-hidden="true"
          />
        )}
      </div>
    </aside>
  );
}
