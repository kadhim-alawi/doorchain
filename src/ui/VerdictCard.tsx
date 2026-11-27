import { nextSteps } from '../inference/nextSteps';
import type { Ok, CheckResult } from '../inference/router/route';
import { CircleAlert } from './CircleAlert';
import { RiskRing } from './RiskRing';
import { SOURCE_LABEL, SURENESS, TACTIC_NOTE, VERDICT_TITLE } from './labels';
import { segments, tacticSpans } from './spans';

export function VerdictCard({ result, text }: { result: Ok<CheckResult>; text: string }) {
  const { verdict, signals, raisedBySignals, basic } = result.value;
  const spans = tacticSpans(text, verdict.tactics, verdict.impersonates);
  const underlined = new Set(spans.map((s) => s.tactic));
  return (
    <section className="card verdict" aria-live="polite">
      <p className="source">
        <strong>{SOURCE_LABEL[result.source]}</strong>
        {result.latencyMs > 0 && ` · ${(result.latencyMs / 1000).toFixed(1)} s`}
        {' · '}<a href="#/receipts">see receipt</a>
      </p>
      {result.fallbackReason && <p className="note">Why: {result.fallbackReason}.</p>}
      {result.limited && <p className="note">Limited read: only the start of a long message was checked on this device.</p>}
      {basic && <p className="note">Basic check: no model answered, so only fixed safety rules ran.</p>}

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

      {text && spans.length > 0 && (
        <blockquote className="quote" role="group" aria-label="Your message, with warning signs underlined">
          {segments(text, spans).map((s, i) => (s.tactic ? <u key={i} title={TACTIC_NOTE[s.tactic].label}>{s.text}</u> : <span key={i}>{s.text}</span>))}
        </blockquote>
      )}

      {verdict.tactics.length > 0 && (
        <ul className="tactics">
          {verdict.tactics.map((t) => (
            <li key={t}>
              <strong>{TACTIC_NOTE[t].label}.</strong> {TACTIC_NOTE[t].note}
              {text && !underlined.has(t) && <span className="muted"> (not tied to one phrase)</span>}
            </li>
          ))}
        </ul>
      )}

      {raisedBySignals && (
        <div className="note" role="note">
          <strong>Raised by safety rules.</strong> {signals.map((s) => s.note).join(' ')}
        </div>
      )}

      <h3>What to do now</h3>
      <ol className="steps">
        {nextSteps(verdict).map((s) => <li key={s}>{s}</li>)}
      </ol>
      <CircleAlert verdict={verdict} />
    </section>
  );
}
