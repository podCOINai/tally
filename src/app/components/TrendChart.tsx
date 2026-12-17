import { useMemo, useState } from 'react';
import type { TimelineEvent, YearSnapshot } from '../../engine';
import { pct } from '../format';

// Categorical slots 1–3 of the validated default palette, assigned in fixed order.
const SERIES = [
  { key: 'bfi', label: 'Boats Floated', color: '#257de0' },
  { key: 'eer', label: 'Extraction rate', color: '#f47230' },
  { key: 'bfiPoorest', label: 'Poorest fifth', color: '#00b894' },
] as const;

const W = 720;
const H = 240;
const PAD = { l: 44, r: 170, t: 14, b: 30 };

/** Extraction and floated boats over the run, one shared percent axis. */
export function TrendChart({ history, regimeYears }: { history: YearSnapshot[]; regimeYears: number[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const n = history.length;
  const x = (i: number) => PAD.l + (n <= 1 ? 0 : (i / (n - 1)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - v) * (H - PAD.t - PAD.b);
  const paths = useMemo(
    () =>
      SERIES.map((s) =>
        history.map((h, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(h[s.key]).toFixed(1)}`).join(''),
      ),
    // History grows in place, so its length is what changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history, n],
  );
  if (n < 2) {
    return <p className="muted small">The chart starts after the first full year.</p>;
  }
  // Direct labels at the line ends, nudged apart so they never collide.
  const last = history[n - 1];
  const ends = SERIES.map((s) => ({ ...s, y: y(last[s.key]) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
  const hv = hover != null ? history[hover] : null;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const yearStep = Math.max(1, Math.ceil(n / 8));
  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div className="legend" style={{ marginTop: 0 }} aria-hidden={table}>
          {SERIES.map((s) => (
            <span key={s.key}>
              <i style={{ background: s.color, height: 3, borderRadius: 2 }} />
              {s.label}
            </span>
          ))}
        </div>
        <button type="button" className="btn-link small" onClick={() => setTable((t) => !t)}>
          {table ? 'Show the chart' : 'Show as a table'}
        </button>
      </div>
      {table ? (
        <div className="table-wrap" style={{ maxHeight: 280, overflowY: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Year</th>
                {SERIES.map((s) => (
                  <th key={s.key}>{s.label}</th>
                ))}
                <th>Families own</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.year}>
                  <td>{h.year}</td>
                  <td>{pct(h.bfi)}</td>
                  <td>{pct(h.eer)}</td>
                  <td>{pct(h.bfiPoorest)}</td>
                  <td>{pct(h.householdLandShare)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ position: 'relative' }}>
          <svg
            className="chart"
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`Extraction ${pct(last.eer)}, Boats Floated ${pct(last.bfi)}, poorest fifth ${pct(last.bfiPoorest)} in year ${last.year}`}
            onPointerMove={(e) => {
              const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
              const px = ((e.clientX - r.left) / r.width) * W;
              const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1));
              setHover(Math.max(0, Math.min(n - 1, i)));
            }}
            onPointerLeave={() => setHover(null)}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#e6edef" strokeWidth={1} />
                <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#4a5b6e">
                  {Math.round(t * 100)}%
                </text>
              </g>
            ))}
            {history.map((h, i) =>
              i % yearStep === 0 || i === n - 1 ? (
                <text key={h.year} x={x(i)} y={H - 10} textAnchor="middle" fontSize={11} fill="#4a5b6e">
                  {h.year}
                </text>
              ) : null,
            )}
            {regimeYears.map((yr) => {
              const i = history.findIndex((h) => h.year >= yr);
              if (i < 0) return null;
              return (
                <g key={yr}>
                  <line x1={x(i)} x2={x(i)} y1={PAD.t} y2={H - PAD.b} stroke="#4a5b6e" strokeDasharray="3 3" strokeWidth={1} />
                  <text x={x(i) + 4} y={PAD.t + 10} fontSize={11} fill="#4a5b6e">
                    Uprising
                  </text>
                </g>
              );
            })}
            {SERIES.map((s, k) => (
              <path key={s.key} d={paths[k]} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {ends.map((e) => (
              <text key={e.key} x={W - PAD.r + 8} y={e.y + 4} fontSize={12} fill="#12294a">
                {e.label} {pct(last[e.key])}
              </text>
            ))}
            {hv ? (
              <g pointerEvents="none">
                <line x1={x(hover!)} x2={x(hover!)} y1={PAD.t} y2={H - PAD.b} stroke="#12294a" strokeWidth={1} opacity={0.4} />
                {SERIES.map((s) => (
                  <circle key={s.key} cx={x(hover!)} cy={y(hv[s.key])} r={4.5} fill={s.color} stroke="#fff" strokeWidth={2} />
                ))}
              </g>
            ) : null}
          </svg>
          {hv ? (
            <div
              role="status"
              style={{
                position: 'absolute',
                top: 8,
                left: `${Math.min(70, (x(hover!) / W) * 100 + 2)}%`,
                background: '#fff',
                border: '1px solid var(--line)',
                borderRadius: 8,
                padding: '8px 10px',
                fontSize: 12.5,
                boxShadow: '0 4px 14px rgba(18,41,74,.12)',
                pointerEvents: 'none',
              }}
            >
              <strong>Year {hv.year}</strong>
              {SERIES.map((s) => (
                <div key={s.key} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.color, display: 'inline-block' }} />
                  {s.label}: {pct(hv[s.key])}
                </div>
              ))}
              <div className="muted">Families own {pct(hv.householdLandShare)} of the fields</div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function regimeYearsOf(events: TimelineEvent[], startSeason: number): number[] {
  return events.filter((e) => e.kind === 'regime' && e.season > startSeason).map((e) => Math.floor((e.season - startSeason) / 4) + 1);
}
