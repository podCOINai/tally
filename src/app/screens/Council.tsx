import { useEffect, useRef, useState } from 'react';
import { ADVISORS, displayYear, generateProposals, seasonName, type Forecast, type Proposal } from '../../engine';
import { useStore } from '../store';
import { pct, signed } from '../format';

const AVATAR_COLORS: Record<string, string> = {
  'The Minister': '#12294a',
  'The Village Elder': '#2f6e74',
  'The Lender': '#8a5a00',
};

export function Council() {
  const { world: w, playing, adopt } = useStore();
  const proposals = generateProposals(w);
  const forecasts = useForecasts(proposals, w.season, playing);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Council chamber</h1>
          <p>
            {proposals.length} proposal{proposals.length === 1 ? '' : 's'} before the council. Advisors can only advise: a rule changes when you press Adopt.
            Every forecast runs 12 possible futures for five years, with and without the change, on the same weather.
          </p>
        </div>
        <div className="advisors" aria-label="Advisors">
          {ADVISORS.map((a) => (
            <span key={a.name} className="avatar" style={{ background: AVATAR_COLORS[a.name] }} title={`${a.name}: ${a.speaksFor}`}>
              {a.initials}
            </span>
          ))}
        </div>
      </div>
      {proposals.length === 0 ? (
        <div className="card">
          <p>The advisors have nothing new to propose. Every lever they would reach for is already on.</p>
        </div>
      ) : null}
      {proposals.map((p) => (
        <ProposalCard
          key={p.id}
          p={p}
          f={forecasts[p.id]}
          disabled={w.ended || w.pendingConstitution}
          onAdopt={() => adopt(p.action, `Adopted the ${p.advisor.replace('The ', '').toLowerCase()}’s proposal: ${p.title.toLowerCase()}`)}
        />
      ))}
      {proposals.length > 1 ? <CompareTable proposals={proposals} forecasts={forecasts} /> : null}
      <section className="card" aria-labelledby="log-h">
        <div className="card-head">
          <h2 id="log-h">Rules adopted in this run</h2>
          <span className="hint">Right 1: every change has a person behind it</span>
        </div>
        {w.ruleChanges.length === 0 ? (
          <p className="muted">None yet.</p>
        ) : (
          <ul className="col" style={{ margin: 0, paddingLeft: 18, gap: 6 }}>
            {[...w.ruleChanges].reverse().map((r, i) => (
              <li key={i}>
                <strong>
                  Year {displayYear(w, r.season)}, {seasonName(r.season)}:
                </strong>{' '}
                {r.description} <span className="muted small">(adopted by a person)</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function useForecasts(proposals: Proposal[], season: number, playing: boolean) {
  const { world } = useStore();
  const [results, setResults] = useState<Record<string, Forecast>>({});
  const workerRef = useRef<Worker | null>(null);
  const reqRef = useRef(0);
  const key = proposals.map((p) => p.id).join(',');
  useEffect(() => {
    if (playing) return;
    if (!workerRef.current) {
      workerRef.current = new Worker(new URL('../forecast.worker.ts', import.meta.url), { type: 'module' });
    }
    const id = ++reqRef.current;
    setResults({});
    const wk = workerRef.current;
    wk.onmessage = (e: MessageEvent<{ id: number; proposalId: string; forecast: Forecast }>) => {
      if (e.data.id !== reqRef.current) return;
      setResults((r) => ({ ...r, [e.data.proposalId]: e.data.forecast }));
    };
    wk.postMessage({ id, world, actions: proposals.map((p) => ({ id: p.id, action: p.action })) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [season, key, playing, world.ruleChanges.length]);
  useEffect(() => () => workerRef.current?.terminate(), []);
  return results;
}

function arrow(a: number, b: number, digits = 0) {
  return `${pct(a, digits)} → ${pct(b, digits)}`;
}

function ProposalCard({ p, f, onAdopt, disabled }: { p: Proposal; f?: Forecast; onAdopt: () => void; disabled: boolean }) {
  return (
    <article className="card proposal" aria-labelledby={`p-${p.id}`}>
      <div className="top">
        <div className="col" style={{ gap: 4, flex: '1 1 380px' }}>
          <span className="by">
            Proposed by {p.advisor.replace(/^The /, 'the ')} · based on {p.basis}
          </span>
          <h2 id={`p-${p.id}`}>{p.title}</h2>
          <p>{p.why}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onAdopt} disabled={disabled}>
          Adopt
        </button>
      </div>
      {f ? (
        <div className="effects" aria-label="Predicted effects over five years">
          <span className="effect">
            Extraction <strong>{arrow(f.baseline.eer.median, f.proposal.eer.median)}</strong>
          </span>
          <span className="effect">
            Poorest fifth floated <strong>{arrow(f.baseline.bfiPoorest.median, f.proposal.bfiPoorest.median)}</strong>
          </span>
          <span className="effect">
            Uprising within 5 years <strong>{arrow(f.baseline.revolt, f.proposal.revolt)}</strong>
          </span>
          <span className="effect">
            Treasury <strong>{signed(f.proposal.treasuryChange - f.baseline.treasuryChange)} bu</strong>
          </span>
          <span className="effect">
            Confidence <strong>{f.confidence}</strong>
          </span>
        </div>
      ) : (
        <p className="muted small" role="status">
          Forecasting 12 futures…
        </p>
      )}
      <div className="opposing">
        <strong>Opposing view, {p.opposing.advisor.replace('The ', 'the ')}:</strong> {p.opposing.text}
      </div>
      <p className="restson">Rests on: {p.restsOn}</p>
    </article>
  );
}

function CompareTable({ proposals, forecasts }: { proposals: Proposal[]; forecasts: Record<string, Forecast> }) {
  const base = Object.values(forecasts)[0]?.baseline;
  return (
    <section className="card" aria-labelledby="cmp-h">
      <div className="card-head">
        <h2 id="cmp-h">Compare the proposals over 5 years</h2>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Proposal</th>
              <th>Extraction</th>
              <th>Poorest fifth floated</th>
              <th>Uprising within 5 years</th>
              <th>Cost to the treasury</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>Do nothing</strong>
              </td>
              <td>{base ? `${pct(base.eer.median)} (${pct(base.eer.low)}–${pct(base.eer.high)})` : '…'}</td>
              <td>{base ? pct(base.bfiPoorest.median) : '…'}</td>
              <td className={base && base.revolt > 0.3 ? 'red' : undefined}>{base ? pct(base.revolt) : '…'}</td>
              <td>None now</td>
            </tr>
            {proposals.map((p) => {
              const f = forecasts[p.id];
              return (
                <tr key={p.id}>
                  <td>
                    <strong>{p.title}</strong>
                  </td>
                  <td>{f ? `${pct(f.proposal.eer.median)} (${pct(f.proposal.eer.low)}–${pct(f.proposal.eer.high)})` : '…'}</td>
                  <td>{f ? pct(f.proposal.bfiPoorest.median) : '…'}</td>
                  <td>{f ? pct(f.proposal.revolt) : '…'}</td>
                  <td>{f ? `${Math.max(0, Math.round(f.baseline.treasuryChange - f.proposal.treasuryChange)).toLocaleString()} bu over 5 years` : '…'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small" style={{ marginTop: 10 }}>
        Medians from 12 simulated futures, with the 10th to 90th percentile range for extraction. Proposals can be combined. TallyJibe is a simplified model for
        learning and testing rules; it doesn’t forecast any real economy.
      </p>
    </section>
  );
}
