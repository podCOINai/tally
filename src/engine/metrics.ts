import type { Household, Tally, World, YearSnapshot } from './types';

export const OPEN_STATUSES = new Set(['active', 'overdue', 'paused']);

export function isOpen(t: Tally): boolean {
  return OPEN_STATUSES.has(t.status);
}

export function displayYear(w: World, season = w.season): number {
  return Math.floor((season - w.startSeason) / 4) + 1;
}

export function seasonName(season: number): string {
  return ['spring', 'summer', 'autumn', 'winter'][((season % 4) + 4) % 4];
}

export function annualNeed(w: World, h: Household): number {
  return h.members * w.params.needPerMemberSeason * 4;
}

export interface FieldIndex {
  owned: number[][]; // household index -> field ids
  farmed: number[][];
}

export function indexFields(w: World): FieldIndex {
  const owned: number[][] = w.households.map(() => []);
  const farmed: number[][] = w.households.map(() => []);
  for (const f of w.fields) {
    if (f.ownerHousehold != null) owned[f.ownerHousehold - 1].push(f.id);
    farmed[f.farmer - 1].push(f.id);
  }
  return { owned, farmed };
}

/** Share of what households produce that leaves them as tax, rent, interest and fees. */
export function extractionRate(w: World): number {
  let produced = 0;
  let extracted = 0;
  for (const h of w.households) {
    for (let i = 0; i < 4; i++) {
      produced += h.produced[i];
      extracted += h.extracted[i];
    }
  }
  return produced > 0 ? extracted / produced : 0;
}

export function householdExtraction(h: Household): number {
  let p = 0;
  let e = 0;
  for (let i = 0; i < 4; i++) {
    p += h.produced[i];
    e += h.extracted[i];
  }
  return p > 0 ? e / p : 0;
}

const FLOAT_TOLERANCE = 0.03;

export function isFloated(h: Household): boolean {
  if (h.wellbeing0 == null) return true;
  return h.wellbeing >= h.wellbeing0 - FLOAT_TOLERANCE;
}

/** Boats Floated: share of households at least as well off as at the run's first harvest. */
export function boatsFloated(w: World): { all: number; poorest: number } {
  let n = 0;
  let f = 0;
  let pn = 0;
  let pf = 0;
  for (const h of w.households) {
    n++;
    const ok = isFloated(h);
    if (ok) f++;
    if (h.poorestFifth) {
      pn++;
      if (ok) pf++;
    }
  }
  return { all: n ? f / n : 1, poorest: pn ? pf / pn : 1 };
}

export function landShares(w: World): {
  households: number;
  lenders: number;
  temple: number;
  state: number;
  byLender: Record<'A' | 'B' | 'C', number>;
} {
  const total = w.fields.length || 1;
  let households = 0;
  let lenders = 0;
  let temple = 0;
  let state = 0;
  const byLender = { A: 0, B: 0, C: 0 };
  for (const f of w.fields) {
    if (f.ownerHousehold != null) households++;
    else if (f.ownerOther === 'temple') temple++;
    else if (f.ownerOther === 'state') state++;
    else if (f.ownerOther) {
      lenders++;
      byLender[f.ownerOther]++;
    }
  }
  return {
    households: households / total,
    lenders: lenders / total,
    temple: temple / total,
    state: state / total,
    byLender: { A: byLender.A / total, B: byLender.B / total, C: byLender.C / total },
  };
}

export function gini(values: number[]): number {
  const v = values.filter((x) => x >= 0).sort((a, b) => a - b);
  const n = v.length;
  const sum = v.reduce((s, x) => s + x, 0);
  if (n === 0 || sum === 0) return 0;
  let cum = 0;
  for (let i = 0; i < n; i++) cum += (i + 1) * v[i];
  return (2 * cum) / (n * sum) - (n + 1) / n;
}

/** Land Gini across every family and lender. */
export function landGini(w: World, idx = indexFields(w)): number {
  const holdings = idx.owned.map((o) => o.length);
  const byLender: Record<string, number> = { A: 0, B: 0, C: 0, temple: 0, state: 0 };
  for (const f of w.fields) if (f.ownerHousehold == null && f.ownerOther) byLender[f.ownerOther]++;
  return gini([...holdings, ...Object.values(byLender)]);
}

export function tenancyRate(w: World, idx = indexFields(w)): number {
  let tenants = 0;
  w.households.forEach((h, i) => {
    if (h.bondedTo) return;
    if (idx.farmed[i].length > idx.owned[i].length) tenants++;
  });
  return tenants / w.households.length;
}

export function bondageRate(w: World): number {
  return w.households.filter((h) => h.bondedTo).length / w.households.length;
}

export function householdDebt(w: World, householdId: number): number {
  let d = 0;
  for (const t of w.tallies) {
    if (t.borrower === householdId && isOpen(t)) d += t.principalOutstanding + t.interestOutstanding;
  }
  return d;
}

export function totalDebt(w: World): number {
  let d = 0;
  for (const t of w.tallies) if (isOpen(t)) d += t.principalOutstanding + t.interestOutstanding;
  return d;
}

export function annualOutput(w: World): number {
  let p = 0;
  for (const h of w.households) for (let i = 0; i < 4; i++) p += h.produced[i];
  return p;
}

export function villageNeedPerSeason(w: World): number {
  let n = 0;
  for (const h of w.households) n += h.members * w.params.needPerMemberSeason;
  return n;
}

export function granaryCover(w: World): number {
  return w.state.granary / Math.max(1, villageNeedPerSeason(w));
}

export function snapshot(w: World): YearSnapshot {
  const idx = indexFields(w);
  const floated = boatsFloated(w);
  const output = annualOutput(w);
  return {
    year: displayYear(w),
    eer: extractionRate(w),
    bfi: floated.all,
    bfiPoorest: floated.poorest,
    householdLandShare: landShares(w).households,
    tenancy: tenancyRate(w, idx),
    bondage: bondageRate(w),
    unrest: w.unrest,
    uprisingOdds: w.uprisingOdds,
    mandate: w.state.mandate,
    granaryCover: granaryCover(w),
    treasury: w.state.treasury,
    gini: landGini(w, idx),
    debtToOutput: output > 0 ? totalDebt(w) / output : 0,
  };
}

/** The headline numbers every screen shows. */
export interface Headline {
  year: number;
  season: string;
  eer: number;
  eerStart: number | null;
  bfi: number;
  bfiPoorest: number;
  mandate: number;
  unrest: number;
  uprisingOdds: number;
  householdLandShare: number;
  lenderLandShare: number;
  granaryCover: number;
  treasury: number;
  tenancyHouseholds: number;
  bondedHouseholds: number;
  openTallies: number;
  capture: number;
}

export function headline(w: World): Headline {
  const idx = indexFields(w);
  const floated = boatsFloated(w);
  const shares = landShares(w);
  let tenants = 0;
  w.households.forEach((h, i) => {
    if (!h.bondedTo && idx.farmed[i].length > idx.owned[i].length) tenants++;
  });
  return {
    year: displayYear(w),
    season: seasonName(w.season),
    eer: extractionRate(w),
    eerStart: w.eerStart,
    bfi: floated.all,
    bfiPoorest: floated.poorest,
    mandate: w.state.mandate,
    unrest: w.unrest,
    uprisingOdds: w.uprisingOdds,
    householdLandShare: shares.households,
    lenderLandShare: shares.lenders,
    granaryCover: granaryCover(w),
    treasury: w.state.treasury,
    tenancyHouseholds: tenants,
    bondedHouseholds: w.households.filter((h) => h.bondedTo).length,
    openTallies: w.tallies.filter(isOpen).length,
    capture: w.state.capture,
  };
}
