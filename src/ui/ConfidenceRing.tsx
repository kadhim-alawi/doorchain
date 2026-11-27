import type { Verdict } from '../inference/schemas';

// The ring shows how sure the check is (high, medium, low), not a probability. The arc length is only a picture of that word.
const FILL: Record<Verdict['confidence'], number> = { high: 0.94, medium: 0.62, low: 0.3 };
const R = 42;
const C = 2 * Math.PI * R;

/** Circular confidence gauge. Decorative: the same information is written next to it, so it is hidden from screen readers.
 *  It takes its colour from the surrounding verdict class (currentColor). */
export function ConfidenceRing({ confidence }: { confidence: Verdict['confidence'] }) {
  const len = C * FILL[confidence];
  return (
    <svg className="ring" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle className="track" cx="50" cy="50" r={R} fill="none" strokeWidth="7" />
      <circle className="disc" cx="50" cy="50" r="34" />
      <circle className="arc" cx="50" cy="50" r={R} fill="none" strokeWidth="7" strokeLinecap="round"
        strokeDasharray={`${len} ${C}`} transform="rotate(-90 50 50)" />
      <text className="word" x="50" y="55" textAnchor="middle">{confidence.toUpperCase()}</text>
    </svg>
  );
}
