import type { CheckResult, Ok } from '../inference/router/route';
import { RiskRing } from './RiskRing';
import { SOURCE_LABEL, SURENESS, VERDICT_TITLE } from './labels';

/** The short result shown in the extension's small window. Same verdict, no extras; the full card is one link away. */
export function CompactCard({ result, text }: { result: Ok<CheckResult>; text: string }) {
  const { verdict } = result.value;
  // The text goes after the # so it never reaches a web server.
  const full = `${location.origin}/#/check?text=${encodeURIComponent(text)}`;
  return (
    <section className="card verdict" aria-live="polite">
      <div className={`vhead v-${verdict.verdict}`}>
        <RiskRing verdict={verdict.verdict} />
        <div className="vtext">
          <h2 className={`v-title v-${verdict.verdict}`}>{VERDICT_TITLE[verdict.verdict]}</h2>
          <p className="muted">
            <span className="badge">{SURENESS[verdict.confidence]}</span>
            {verdict.impersonates.toLowerCase() !== 'none' && <> Pretends to be: {verdict.impersonates}</>}
          </p>
        </div>
      </div>
      <p>{verdict.reason}</p>
      <p className="source"><strong>{SOURCE_LABEL[result.source]}</strong></p>
      <p><a href={full} target="_blank" rel="noopener">Open full result</a></p>
    </section>
  );
}
