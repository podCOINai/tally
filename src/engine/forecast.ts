// Forecasts: run many possible futures with and without a change, on the same random draws,
// so a proposal's predicted effect comes with a range rather than a single guess.
import { seedRng } from './rng';
import { declareAmnesty, setLevers, stepSeasons, type AmnestyScope } from './sim';
import { boatsFloated, extractionRate } from './metrics';
import type { Levers, World } from './types';

export type Action =
  | { type: 'levers'; changes: Partial<Levers> }
  | { type: 'amnesty'; scope: AmnestyScope; returnFields: boolean }
  | { type: 'none' };

export function applyAction(w: World, a: Action, description?: string) {
  if (a.type === 'levers') setLevers(w, a.changes, description);
  else if (a.type === 'amnesty') declareAmnesty(w, a.scope, a.returnFields);
}

export interface Range {
  median: number;
  low: number;
  high: number;
}

export interface Outcome {
  eer: Range;
  bfiPoorest: Range;
  bfi: Range;
  /** Share of futures with an uprising. */
  revolt: number;
  /** Average change in the treasury, in bushels. */
  treasuryChange: number;
}

export interface Forecast {
  years: number;
  futures: number;
  baseline: Outcome;
  proposal: Outcome;
  confidence: 'high' | 'medium' | 'low';
}

function range(xs: number[]): Range {
  const s = [...xs].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
  return { median: q(0.5), low: q(0.1), high: q(0.9) };
}

function runFutures(w: World, action: Action, futures: number, seasons: number): Outcome {
  const eer: number[] = [];
  const bfi: number[] = [];
  const poorest: number[] = [];
  let revolts = 0;
  let treasury = 0;
  for (let k = 0; k < futures; k++) {
    const f = structuredClone(w);
    f.rng = seedRng(`${w.seed}:${w.season}:future:${k}`);
    f.pendingConstitution = false;
    f.ended = false;
    f.years = Math.max(f.years, Math.ceil((f.season - f.startSeason + seasons) / 4) + 1);
    if (action.type !== 'none') applyAction(f, action);
    const before = f.revolts;
    const t0 = f.state.treasury;
    stepSeasons(f, seasons, { autoConstitution: 'return' });
    eer.push(extractionRate(f));
    const b = boatsFloated(f);
    bfi.push(b.all);
    poorest.push(b.poorest);
    if (f.revolts > before) revolts++;
    treasury += f.state.treasury - t0;
  }
  return { eer: range(eer), bfi: range(bfi), bfiPoorest: range(poorest), revolt: revolts / futures, treasuryChange: treasury / futures };
}

export function forecast(w: World, action: Action, opts: { futures?: number; years?: number } = {}): Forecast {
  const futures = opts.futures ?? 12;
  const years = opts.years ?? 5;
  const baseline = runFutures(w, { type: 'none' }, futures, years * 4);
  const proposal = runFutures(w, action, futures, years * 4);
  const spread = (r: Range) => Math.max(0.01, r.high - r.low);
  const eerEffect = Math.abs(proposal.eer.median - baseline.eer.median) / spread(baseline.eer);
  const bfiEffect = Math.abs(proposal.bfi.median - baseline.bfi.median) / spread(baseline.bfi);
  const effect = Math.max(eerEffect, bfiEffect);
  return { years, futures, baseline, proposal, confidence: effect > 1 ? 'high' : effect > 0.4 ? 'medium' : 'low' };
}
