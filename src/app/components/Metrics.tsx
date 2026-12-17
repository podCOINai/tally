import type { Headline } from '../../engine';
import { pct } from '../format';

/** The two headline numbers, plus the mandate and uprising odds, at the top of every screen. */
export function Metrics({ h }: { h: Headline }) {
  const eerColor = h.eer >= 0.3 ? 'var(--critical)' : h.eer >= 0.15 ? 'var(--gold)' : 'var(--teal)';
  const odds = h.uprisingOdds;
  return (
    <section className="metrics" aria-label="Headline metrics">
      <div className="metric">
        <span className="label">Effective extraction rate</span>
        <span className="value">{pct(h.eer)}</span>
        <div className="bar" aria-hidden="true">
          <div style={{ width: pct(Math.min(1, h.eer)), background: eerColor }} />
        </div>
        <span className="note">
          of what families produce goes to tax, rent and interest.{h.eerStart != null ? ` ${pct(h.eerStart)} at the first harvest.` : ''}
        </span>
      </div>
      <div className="metric">
        <span className="label">Boats Floated</span>
        <span className="value">{pct(h.bfi)}</span>
        <span className="note">
          of households are as well off as at the first harvest. Poorest fifth: <strong style={{ color: h.bfiPoorest < 0.5 ? undefined : 'var(--teal)' }}>{pct(h.bfiPoorest)}</strong>
        </span>
      </div>
      <div className="metric">
        <span className="label">Mandate</span>
        <span className="value">
          {Math.round(h.mandate)}
          <small> / 100</small>
        </span>
        <div className="bar" aria-hidden="true">
          <div style={{ width: `${h.mandate}%`, background: 'var(--teal)' }} />
        </div>
        <span className="note">The state’s legitimacy, from relief, fair rates, granary cover and lender capture.</span>
      </div>
      <div className={`metric${odds >= 0.05 ? ' alert' : ''}`}>
        <span className="label">Uprising odds</span>
        <span className="value">{pct(odds)}</span>
        <span className="note">next season. Unrest index {h.unrest.toFixed(2)}.</span>
      </div>
    </section>
  );
}
