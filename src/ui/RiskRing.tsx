import type { Verdict } from '../inference/schemas';

// The ring shows the risk level that goes with the verdict, as a picture of the word. It is not a probability.
// "Low" is never green and never says "safe": a check cannot promise that (blueprint: there is no "safe" verdict).
// The words are deliberately different from the confidence badge ("very sure" ...), so the two are never mixed up.
const LEVEL: Record<Verdict['verdict'], { word: string; sub: string; fill: number }> = {
  likely_scam: { word: 'ALERT', sub: '', fill: 0.94 },
  suspicious: { word: 'CAUTION', sub: '', fill: 0.62 },
  no_red_flags: { word: 'NO FLAGS', sub: '', fill: 0.2 },
  cannot_tell: { word: 'UNCLEAR', sub: '', fill: 0 },
};
const R = 42;
const C = 2 * Math.PI * R;

/** Circular risk gauge beside the verdict title. Decorative: the verdict is written in words next to it, so it is hidden
 *  from screen readers. Colour comes from the verdict class (.v-*) through currentColor. */
export function RiskRing({ verdict }: { verdict: Verdict['verdict'] }) {
  const { word, sub, fill } = LEVEL[verdict];
  return (
    <svg className="ring" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle className="track" cx="50" cy="50" r={R} fill="none" strokeWidth="7" />
      <circle className="disc" cx="50" cy="50" r="34" />
      {fill > 0
        ? <circle className="arc" cx="50" cy="50" r={R} fill="none" strokeWidth="7" strokeLinecap="round"
            strokeDasharray={`${C * fill} ${C}`} transform="rotate(-90 50 50)" />
        // Unsure: a dotted full circle, so it never looks like a low or high amount.
        : <circle className="arc" cx="50" cy="50" r={R} fill="none" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 9.4" />}
      <text className="word" x="50" y={sub ? 49 : 54} textAnchor="middle">{word}</text>
      {sub && <text className="sub" x="50" y="62" textAnchor="middle">{sub}</text>}
    </svg>
  );
}
