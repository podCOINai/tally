import { useState } from 'react';
import {
  displayYear,
  headline,
  landShares,
  leverLabel,
  seasonName,
  type AmnestyScope,
  type Levers,
  type World,
} from '../../engine';
import { useStore } from '../store';
import { Metrics } from '../components/Metrics';
import { TrendChart, regimeYearsOf } from '../components/TrendChart';
import { Dialog } from '../components/Dialog';
import { pct } from '../format';

export function Village() {
  const { world: w } = useStore();
  const h = headline(w);
  return (
    <>
      <Metrics h={h} />
      <ElderBanner w={w} />
      <div className="row">
        <FieldsCard w={w} />
        <RulesCard w={w} />
      </div>
      <section className="card" aria-labelledby="trend-h">
        <div className="card-head">
          <h2 id="trend-h">Over the run</h2>
          <span className="hint">Hover for any year. Dashed lines mark uprisings that replaced the dynasty.</span>
        </div>
        <TrendChart history={w.history} regimeYears={regimeYearsOf(w.events, w.startSeason)} />
      </section>
      <Timeline w={w} />
    </>
  );
}

function ElderBanner({ w }: { w: World }) {
  const y = w.lastYearStats;
  if (w.ended) {
    return (
      <div className="banner good" role="status">
        <p>
          <strong>The run is over.</strong> Compare it with another rule set by starting a new run with the same seed, or save it as a file to share.
        </p>
      </div>
    );
  }
  if (!y) {
    return (
      <div className="banner">
        <p>
          <strong>The Village Elder:</strong> Press Play or step a season to begin. Every rule you adopt is logged, and only you can adopt one.
        </p>
        <a className="btn btn-primary" href="#/council">
          Open the council
        </a>
      </div>
    );
  }
  const parts: string[] = [];
  if (y.familiesLostLand > 0) parts.push(`${y.familiesLostLand} lost land to lenders`);
  if (y.funeralLoans > 0) parts.push(`${y.funeralLoans} borrowed to pay for funerals`);
  if (y.hungryFamilies > 0) parts.push(`${y.hungryFamilies} went hungry`);
  if (y.newBondage > 0) parts.push(`${y.newBondage} ${y.newBondage === 1 ? 'was' : 'were'} taken into bondage`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  const text = parts.length ? `Last year, of ${w.households.length} families, ${list}.` : 'A quiet year: no family lost land and no one went hungry.';
  return (
    <div className={`banner${y.familiesLostLand > 10 || y.newBondage > 3 ? ' critical' : ''}`}>
      <p>
        <strong>The Village Elder:</strong> {text}
      </p>
      <a className="btn btn-primary" href="#/council">
        Open the council
      </a>
    </div>
  );
}

function FieldsCard({ w }: { w: World }) {
  const shares = landShares(w);
  const tenants = headline(w).tenancyHouseholds;
  const bonded = w.households.filter((h) => h.bondedTo).length;
  return (
    <section className="card grow" style={{ flexBasis: 420 }} aria-labelledby="fields-h">
      <div className="card-head">
        <h2 id="fields-h">Who owns the fields</h2>
        <span className="hint">
          {w.fields.length} fields · lenders hold {pct(shares.lenders)}
        </span>
      </div>
      <div className="fieldgrid" role="img" aria-label={`Families own ${pct(shares.households)} of fields, lenders ${pct(shares.lenders)}`}>
        {w.fields.map((f) => (
          <span
            key={f.id}
            className={
              f.ownerHousehold != null ? (f.pledgedTo ? 'pledged' : '') : f.ownerOther === 'temple' ? 'temple' : f.ownerOther === 'state' ? 'state' : 'lender'
            }
          />
        ))}
      </div>
      <div className="legend">
        <span>
          <i style={{ background: '#d6ecee', border: '1px solid #8fc6ca' }} />
          Farmed by its owner ({pct(shares.households)})
        </span>
        <span>
          <i style={{ background: 'repeating-linear-gradient(45deg, #d6ecee 0 3px, #f2b134 3px 5px)' }} />
          Pledged as collateral
        </span>
        <span>
          <i style={{ background: '#f2b134', border: '1px solid #d39417' }} />
          Owned by lenders, rented back ({pct(shares.lenders)})
        </span>
      </div>
      <div className="stats3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
        <div className="stat">
          <span>Granary</span>
          <strong>{w.levers.granary ? `${headline(w).granaryCover.toFixed(1)} seasons` : 'None'}</strong>
        </div>
        <div className="stat">
          <span>Tenants or in bondage</span>
          <strong>
            {tenants + bonded} of {w.households.length} families
          </strong>
        </div>
        <div className="stat">
          <span>Temple endowment</span>
          <strong>{w.endowment ? `${Math.round(w.endowment.principal).toLocaleString()} bu principal` : 'Not founded'}</strong>
        </div>
        <div className="stat">
          <span>Treasury</span>
          <strong>{Math.round(w.state.treasury).toLocaleString()} bu</strong>
        </div>
      </div>
    </section>
  );
}

const TOGGLES: { key: keyof Levers; detail: string }[] = [
  { key: 'stateLoanAgency', detail: 'Interest-free emergency loans for 90 days, then 10% a year' },
  { key: 'granary', detail: 'Buys grain in good years, lends it cheaply in bad' },
  { key: 'famineRelief', detail: 'Pauses payments and hands out grain when a harvest fails' },
  { key: 'collateralProtections', detail: 'No seizing tools, homes or children, and no bondage' },
  { key: 'endowment', detail: 'Donated principal lent forever at 15% a year; interest feeds the hungry' },
  { key: 'billOfRights', detail: 'Rights 1 to 6: cost limit, relief, fresh start, last field protected' },
];

function RulesCard({ w }: { w: World }) {
  const { adopt } = useStore();
  const [amnesty, setAmnesty] = useState(false);
  const lv = w.levers;
  const set = (changes: Partial<Levers>) => adopt({ type: 'levers', changes });
  return (
    <section className="card grow" style={{ flexBasis: 320 }} aria-labelledby="rules-h">
      <div className="card-head">
        <h2 id="rules-h">Your rules</h2>
      </div>
      <p className="muted small" style={{ marginBottom: 12 }}>
        Changes take effect next season. Advisors suggest; only you decide.
      </p>
      <div className="col" style={{ gap: 8 }}>
        {TOGGLES.map((t) => (
          <button key={t.key} type="button" className="lever" aria-pressed={Boolean(lv[t.key])} onClick={() => set({ [t.key]: !lv[t.key] })}>
            <span className="text">
              <strong>{leverLabel(t.key)}</strong>
              <span>{t.detail}</span>
            </span>
            <span className="switch" aria-hidden="true" />
          </button>
        ))}
        <div className="lever-select">
          <label htmlFor="cap" className="text" style={{ display: 'flex', flexDirection: 'column' }}>
            <strong>Interest cap</strong>
            <span className="muted small">Early Indian codes: 15% a year</span>
          </label>
          <select id="cap" value={lv.interestCapAnnual ?? ''} onChange={(e) => set({ interestCapAnnual: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">None</option>
            <option value="0.15">15% a year</option>
            <option value="0.24">24% a year</option>
            <option value="0.36">36% a year</option>
          </select>
        </div>
        <div className="lever-select">
          <label htmlFor="stop" className="text" style={{ display: 'flex', flexDirection: 'column' }}>
            <strong>Interest stops at principal</strong>
            <span className="muted small">No loan costs more than a multiple of what was lent</span>
          </label>
          <select id="stop" value={lv.stopAtPrincipal ?? ''} onChange={(e) => set({ stopAtPrincipal: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">Never</option>
            <option value="1">At 1× principal</option>
            <option value="2">At 2× principal</option>
          </select>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setAmnesty(true)} style={{ marginTop: 6 }}>
          Declare a debt amnesty…
        </button>
        <details style={{ marginTop: 6 }}>
          <summary className="small muted" style={{ cursor: 'pointer' }}>
            Historical playback
          </summary>
          <div style={{ marginTop: 8 }}>
            <button type="button" className="lever" aria-pressed={lv.statusPricing} onClick={() => set({ statusPricing: !lv.statusPricing })}>
              <span className="text">
                <strong>Status-based pricing</strong>
                <span>Lenders charge the west quarter more, as later Indian codes set rates by caste. Shown to explain right 3, never as a recommendation.</span>
              </span>
              <span className="switch" aria-hidden="true" />
            </button>
          </div>
        </details>
      </div>
      {amnesty ? <AmnestyDialog onClose={() => setAmnesty(false)} /> : null}
    </section>
  );
}

function AmnestyDialog({ onClose }: { onClose: () => void }) {
  const { adopt } = useStore();
  const [scope, setScope] = useState<AmnestyScope>('pastPrincipal');
  const [returnFields, setReturnFields] = useState(true);
  const options: { id: AmnestyScope; label: string; detail: string }[] = [
    { id: 'pastPrincipal', label: 'Loans whose interest has passed the principal', detail: 'The standard Chinese annulment' },
    { id: 'poorest', label: 'Debts of the poorest fifth', detail: 'Targeted forgiveness' },
    { id: 'all', label: 'All private debts', detail: 'A clean slate, as after a regime change' },
  ];
  return (
    <Dialog title="Declare a debt amnesty" onClose={onClose}>
      <p className="muted">
        An amnesty cancels private tallies. Lenders add about a point a month to new loans for ten years afterwards, unless a cap or public credit holds rates
        down.
      </p>
      <div className="col" style={{ gap: 8 }}>
        {options.map((o) => (
          <label key={o.id} className="radio">
            <input type="radio" name="scope" checked={scope === o.id} onChange={() => setScope(o.id)} />
            <span>
              <strong>{o.label}</strong>
              <small>{o.detail}</small>
            </span>
          </label>
        ))}
      </div>
      <label className="radio">
        <input type="checkbox" checked={returnFields} onChange={(e) => setReturnFields(e.target.checked)} />
        <span>
          <strong>Return fields seized from these families in the last 30 years</strong>
          <small>Lenders lose the land; the families who farm it own it again</small>
        </span>
      </label>
      <div className="buttons">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            adopt({ type: 'amnesty', scope, returnFields });
            onClose();
          }}
        >
          Declare the amnesty
        </button>
      </div>
    </Dialog>
  );
}

function Timeline({ w }: { w: World }) {
  const events = [...w.events].reverse().slice(0, 12);
  return (
    <section className="card" id="timeline" aria-labelledby="tl-h">
      <div className="card-head">
        <h2 id="tl-h">What happened</h2>
        <span className="hint">Newest first</span>
      </div>
      {events.length === 0 ? (
        <p className="muted">Nothing yet.</p>
      ) : (
        <ol className="timeline" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {events.map((e, i) => (
            <li key={`${e.season}-${i}`} className={`event ${e.severity}`}>
              <span className="when">
                Year {Math.max(1, displayYear(w, e.season))}, {seasonName(e.season)}
              </span>
              {e.text}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
