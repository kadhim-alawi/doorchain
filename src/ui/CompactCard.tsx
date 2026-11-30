import type { CheckResult, HandedResult, Ok } from '../inference/router/route';
import { nextSteps } from '../inference/nextSteps';
import { RiskRing } from './RiskRing';
import { SOURCE_LABEL, SURENESS, VERDICT_TITLE } from './labels';

/** The short result shown in the extension's small window. Same verdict, no extras; the full card is one link away. */
export function CompactCard({ result, text }: { result: Ok<CheckResult>; text: string }) {
  const { verdict } = result.value;
  // The text goes after the # so it never reaches a web server.
  // The finished result goes too (also after the #), so the full page shows this same answer instead of asking the model again.
  const handed: HandedResult = { v: verdict, source: result.source, mode: result.mode, ms: result.latencyMs, pv: result.promptVersion };
  const full = `${location.origin}/#/check?run=1&text=${encodeURIComponent(text)}${result.value.basic ? '' : `&res=${encodeURIComponent(JSON.stringify(handed))}`}`;
  return (
    <section className="card verdict" aria-live="polite">
      <div className={`vhead v-${verdict.verdict}`}>
        <RiskRing verdict={verdict.verdict} />
        <div className="vtext">
          <h2 className={`v-title v-${verdict.verdict}`}>{VERDICT_TITLE[verdict.verdict]}</h2>
          <p className="muted">
            <span className="badge">{SURENESS[verdict.confidence]}</span>
            {verdict.impersonates.toLowerCase() !== 'none' && <span className="imp">Pretends to be: {verdict.impersonates}</span>}
          </p>
        </div>
      </div>
      <p>{verdict.reason}</p>
      {/* The full card lists the steps; the small card only keeps the one line that matters most for a green result. */}
      {verdict.verdict === 'no_red_flags' && <p className="note">{nextSteps(verdict)[0]}</p>}
      <p className="source"><strong>{SOURCE_LABEL[result.source]}</strong></p>
      <p><a href={full} target="_blank" rel="noopener">Open full result</a></p>
    </section>
  );
}
