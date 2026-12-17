import { useMemo, useState } from 'react';
import {
  balanceOf,
  checkFit,
  displayYear,
  isOpen,
  lenderName,
  owedUnderRights,
  seasonName,
  shortPrint,
  fingerprint,
  statusLabel,
  type FitResult,
  type Tally,
  type World,
} from '../../engine';
import { useStore } from '../store';
import { monthly } from '../format';

type Filter = 'all' | 'overdue' | 'past' | 'mismatch' | 'closed';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Open' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'past', label: 'Interest past principal' },
  { id: 'mismatch', label: 'Halves don’t match' },
  { id: 'closed', label: 'Closed' },
];

function chipClass(t: Tally) {
  if (t.lenderAlteration && isOpen(t)) return 'chip warn';
  switch (t.status) {
    case 'overdue':
      return 'chip critical';
    case 'paused':
      return 'chip info';
    case 'active':
      return 'chip';
    case 'repaid':
    case 'forgiven':
    case 'expired':
      return 'chip good';
    default:
      return 'chip critical';
  }
}

const yearLabel = (w: World, s: number) => {
  const y = displayYear(w, s);
  return y >= 1 ? `year ${y}` : `${1 - y} yr before the run`;
};
const when = (w: World, s: number) => `${seasonName(s)}, ${yearLabel(w, s)}`;
const PURPOSE: Record<string, string> = {
  Funeral: 'a funeral',
  Hunger: 'food',
  Illness: 'illness',
  'Flood relief': 'flood relief',
  Drought: 'the drought',
};

export function Ledger() {
  const { world: w, touch } = useStore();
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [fit, setFit] = useState<FitResult | null>(null);
  const [limit, setLimit] = useState(40);
  const rows = useMemo(() => {
    const list = w.tallies.filter((t) => {
      switch (filter) {
        case 'all':
          return isOpen(t);
        case 'overdue':
          return t.status === 'overdue';
        case 'past':
          return isOpen(t) && t.interestCharged > t.principal;
        case 'mismatch':
          return isOpen(t) && t.lenderAlteration != null;
        case 'closed':
          return !isOpen(t);
      }
    });
    return list.sort((a, b) => (filter === 'closed' ? (b.closedSeason ?? 0) - (a.closedSeason ?? 0) : b.interestCharged / b.principal - a.interestCharged / a.principal));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w.tallies, w.season, filter]);
  const t = w.tallies.find((x) => x.id === selected) ?? rows[0] ?? null;
  const openCount = w.tallies.filter(isOpen).length;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tally ledger</h1>
          <p>
            Every loan has two matching halves, one for each party. Neither side can change the terms alone. {openCount} open tallies, year {displayYear(w)}.
          </p>
        </div>
      </div>
      <div className="filters" role="group" aria-label="Filter tallies">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className="filter"
            aria-pressed={filter === f.id}
            onClick={() => {
              setFilter(f.id);
              setSelected(null);
              setFit(null);
              setLimit(40);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>
      <section className="card" style={{ padding: 0 }} aria-label="Tallies">
        <div className="table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Tally</th>
                <th>Borrower</th>
                <th>Lender</th>
                <th>Purpose</th>
                <th>Borrowed</th>
                <th>Paid</th>
                <th>Interest vs principal</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((r) => (
                <tr
                  key={r.id}
                  className={`selectable${t && r.id === t.id ? ' selected' : ''}`}
                  onClick={() => {
                    setSelected(r.id);
                    setFit(null);
                  }}
                >
                  <td>
                    <button
                      type="button"
                      className="btn-link"
                      style={{ color: 'var(--ink)', textDecoration: 'none' }}
                      onClick={() => {
                        setSelected(r.id);
                        setFit(null);
                      }}
                    >
                      {r.id}
                    </button>
                  </td>
                  <td>Household {r.borrower}</td>
                  <td>{lenderName(r.lender)}</td>
                  <td>
                    {r.purpose}, {yearLabel(w, r.issued)}
                  </td>
                  <td>{r.principal} bu</td>
                  <td>{Math.round(r.paid)} bu</td>
                  <td className={r.interestCharged > r.principal ? 'red' : undefined}>{Math.round((r.interestCharged / r.principal) * 100)}%</td>
                  <td>
                    <span className={chipClass(r)}>{statusLabel(r)}</span>
                  </td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="muted">
                    No tallies match.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {rows.length > limit ? (
          <div style={{ padding: 12 }}>
            <button type="button" className="btn btn-small" onClick={() => setLimit((l) => l + 80)}>
              Show more ({rows.length - limit} left)
            </button>
          </div>
        ) : null}
      </section>
      {t ? (
        <TallyDetail
          w={w}
          t={t}
          fit={fit}
          onFit={() => {
            setFit(checkFit(w, t));
            touch();
          }}
        />
      ) : null}
      <section className="jubilee" aria-labelledby="jub-h">
        <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
          <path d="M6 8h13l-3 5 3 5-3 5 3 5-3 4H6z" fill="none" stroke="#F2B134" strokeWidth="2.5" />
          <path d="M25 8h13v24H25l3-4-3-5 3-5-3-5 3-5z" fill="none" stroke="#8FC6CA" strokeWidth="2.5" />
          <path d="M4 38c6-4 10 4 18 0s12 4 18 0" fill="none" stroke="#8FC6CA" strokeWidth="2.5" />
        </svg>
        <div className="grow">
          <span className="eyebrow">Coming in a future release</span>
          <h2 id="jub-h" style={{ color: '#fff' }}>
            The Jubilee ledger
          </h2>
          <p>
            Choose a class of debt to forgive, such as medical bills resold for pennies on the dollar, buy it back or cancel it, and see every household’s balance
            change. Inspired by the debt amnesties in the source and by John Oliver’s 2016 show that bought almost $15 million of medical debt for under $60,000
            and had it forgiven for about 9,000 people.
          </p>
        </div>
        <a className="btn btn-gold" href="#/amendments">
          Tell us how it should work
        </a>
      </section>
    </>
  );
}

function TallyDetail({ w, t, fit, onFit }: { w: World; t: Tally; fit: FitResult | null; onFit: () => void }) {
  const owed = balanceOf(t);
  const rights = owedUnderRights(t);
  const mismatch = fit && !fit.match;
  const half = (side: 'borrower' | 'lender') => {
    const altered = side === 'lender' && t.lenderAlteration;
    const principal = altered && t.lenderAlteration!.field === 'principal' ? t.lenderAlteration!.value : t.principal;
    const print = fingerprint(t, side);
    return (
      <div className="half">
        <span className="who">{side === 'borrower' ? `Borrower’s half · Household ${t.borrower}` : `Lender’s half · ${lenderName(t.lender)}`}</span>
        <span>
          Principal: <strong className={mismatch && altered ? 'diff' : undefined}>{principal} bu</strong>
        </span>
        <span>
          Rate:{' '}
          <strong>
            {monthly(t.rateMonthly)}
            {t.compound ? ', compounding' : ', simple'}
          </strong>
          {t.graceSeasons ? ' after 90 interest-free days' : ''}
        </span>
        <span>
          Interest charged so far: <strong>{Math.round(t.interestCharged)} bu</strong> ({Math.round((t.interestCharged / t.principal) * 100)}% of principal)
        </span>
        <span>
          Paid: <strong>{Math.round(t.paid)} bu</strong> · Still owed: <strong>{Math.round(owed)} bu</strong>
        </span>
        <span>
          Collateral: <strong>{t.collateral.join(', ')}</strong>
        </span>
        <span>
          Cost limit: <strong>{t.costLimitMultiple != null ? `interest stops at ${t.costLimitMultiple}× principal` : 'none under these rules'}</strong>
        </span>
        <span>
          Relief rights: <strong>{t.reliefRights.length ? t.reliefRights.join('; ') : 'none under these rules'}</strong>
        </span>
        <span>
          Passes to heirs: <strong>{t.inheritance === 'never' ? 'never' : 'yes'}</strong>
        </span>
        <span>
          AI involvement: <strong>{t.aiDisclosure}</strong>
        </span>
        <code>Fingerprint {shortPrint(print)}</code>
      </div>
    );
  };
  return (
    <section className="card" aria-labelledby="tally-h">
      <div className="card-head">
        <h2 id="tally-h">Tally {t.id}</h2>
        <span className="hint">
          {t.principal} bushels borrowed by Household {t.borrower} from {lenderName(t.lender)} for {PURPOSE[t.purpose] ?? t.purpose.toLowerCase()}, {when(w, t.issued)}
        </span>
      </div>
      <div className="row" style={{ gap: 10, marginBottom: 14 }}>
        <button type="button" className="btn btn-primary" onClick={onFit}>
          Check the fit
        </button>
      </div>
      <div className={`halves${mismatch ? ' mismatch' : ''}`}>
        {half('borrower')}
        {half('lender')}
      </div>
      <div className={`fitline${fit ? (fit.match ? ' ok' : ' bad') : ''}`} style={{ marginTop: 12 }} role="status">
        {fit
          ? fit.match
            ? `The halves fit. Both fingerprints match (${shortPrint(fit.borrowerPrint)}).`
            : `The halves don’t fit. ${fit.differences.map((d) => `${d.field}: borrower’s half says ${d.borrower}, lender’s half says ${d.lender}`).join('; ')}. Right 7 would open a review.`
          : t.lastFitCheck != null
            ? `Last checked in ${yearLabel(w, t.lastFitCheck)}. Press Check the fit to compare both halves now.`
            : 'Not checked yet. Press Check the fit to compare both halves.'}
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <div className="grow">
          <h3 style={{ marginBottom: 8 }}>Receipts on both halves</h3>
          {t.receipts.length === 0 ? (
            <p className="muted small">No payments yet.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>
              {t.receipts.slice(-8).map((r, i) => (
                <li key={i}>
                  {when(w, r.season)}: {r.amount > 0 ? `${r.amount} bu · ` : ''}
                  {r.note}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="grow note-gold">
          {t.interestCharged > t.principal ? (
            <>
              <strong>Under the AI Bill of Rights,</strong> interest on this loan would have stopped at {rights.interestLimit} bushels (right 4).{' '}
              {isOpen(t) ? `Household ${t.borrower} would owe at most ${Math.round(rights.owed)} bushels today, not ${Math.round(owed)}.` : null}
            </>
          ) : (
            <>
              <strong>Under the AI Bill of Rights,</strong> this tally would also pause automatically after a failed harvest, a death or a serious illness (right
              5), and would never pass to the borrower’s heirs (right 6).
            </>
          )}
        </div>
      </div>
    </section>
  );
}
