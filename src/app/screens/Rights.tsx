import { LATER_RIGHTS, checkRights, headline, rightsSummary, type TripStatus } from '../../engine';
import { useStore } from '../store';
import { Metrics } from '../components/Metrics';

const CHIP: Record<TripStatus, { cls: string; label: string }> = {
  holding: { cls: 'chip good', label: '✓ Holding' },
  watch: { cls: 'chip warn', label: '! Watch' },
  fired: { cls: 'chip critical', label: '✕ Fired' },
};

export function Rights() {
  const { world: w, adopt } = useStore();
  const checks = checkRights(w);
  const sum = rightsSummary(checks);
  const on = w.levers.billOfRights;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Rights and tripwires</h1>
          <p>
            Rights 1 to 6 of the 2026 AI Bill of Rights run in this release’s rules engine. Each has a measurable tripwire. In the real world, a fired tripwire
            opens a review that a person must answer.
          </p>
        </div>
        <div className="row" style={{ gap: 10 }}>
          <button
            type="button"
            className={on ? 'btn' : 'btn btn-primary'}
            onClick={() => adopt({ type: 'levers', changes: { billOfRights: !on } })}
            aria-pressed={on}
          >
            {on ? 'Switch the Bill of Rights off' : 'Switch the Bill of Rights on'}
          </button>
          <a className="btn" href="#/amendments">
            Propose an amendment
          </a>
        </div>
      </div>
      <Metrics h={headline(w)} />
      <section className="summary" aria-label="Tripwire summary">
        <div className="metric">
          <span className="label">Holding</span>
          <span className="value" style={{ color: 'var(--good)' }}>
            {sum.holding}
          </span>
        </div>
        <div className="metric">
          <span className="label">To watch</span>
          <span className="value" style={{ color: '#8a5a00' }}>
            {sum.watch}
          </span>
        </div>
        <div className={`metric${sum.fired ? ' alert' : ''}`}>
          <span className="label">Fired</span>
          <span className="value">{sum.fired}</span>
        </div>
        <div className="metric">
          <span className="label">Bill of Rights</span>
          <span className="value" style={{ fontSize: 22, paddingTop: 6 }}>
            {on ? 'Enforced' : 'Not enforced'}
          </span>
        </div>
      </section>
      <section className="card" style={{ padding: 0 }} aria-label="Rights 1 to 6">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Right</th>
                <th>Requirement in TallyJibe</th>
                <th>Tripwire</th>
                <th>Now</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {checks.map((c) => (
                <tr key={c.n}>
                  <td style={{ minWidth: 180 }}>
                    <strong>
                      {c.n}. {c.title}
                    </strong>
                    <div className="muted small" style={{ marginTop: 4 }}>
                      {c.right}
                    </div>
                    <div className="small" style={{ marginTop: 4 }}>
                      <em>Lesson:</em> {c.lesson}
                    </div>
                  </td>
                  <td>{c.requirement}</td>
                  <td>{c.tripwire}</td>
                  <td>{c.now}</td>
                  <td>
                    <span className={CHIP[c.status].cls}>{CHIP[c.status].label}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="card" aria-labelledby="later-h">
        <div className="card-head">
          <h2 id="later-h">Rights 7 to 12 arrive in phase 2</h2>
        </div>
        <p className="muted" style={{ marginBottom: 10 }}>
          The full simulator adds the rest of the 2026 AI Bill of Rights, the AI lender in modern mode, and live tripwires for community pilots. The Tally ledger’s fit
          check already shows what right 7 protects.
        </p>
        <ul className="col" style={{ margin: 0, paddingLeft: 18, gap: 4 }}>
          {LATER_RIGHTS.map((r) => (
            <li key={r.n}>
              {r.n}. {r.title}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
