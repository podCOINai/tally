import { intBetween, pickWeighted, rand, seedRng } from './rng';
import { emptyYearStats, logEvent, stepSeason } from './sim';
import { extractionRate, landShares } from './metrics';
import type { Field, Household, Levers, Params, World } from './types';

export const DEFAULT_PARAMS: Params = {
  households: 240,
  fieldYield: 11,
  needPerMemberSeason: 1,
  laborPerMemberSeason: 0.25,
  taxShare: 1 / 30,
  rentShare: 0.5,
  funeralCost: 20,
  lenderBaseRateMonthly: 0.04,
  lenderRiskPremiumMonthly: 0.02,
  lenderMarketPowerMonthly: 0.02,
  distressLandPrice: 24,
  bushelsPerPledgedField: 12,
  disasterChance: 0.12,
  epidemicChance: 0.05,
  raidChance: 0.04,
  grievanceTolerance: 0.2,
  stateAllocationPerSeason: 150,
  adminCostPerSeason: 120,
  harvestsBeforeForeclosure: 2,
  revoltsEnabled: true,
  harshCollateral: true,
  endowmentPrincipal: 5000,
  endowmentRateAnnual: 0.15,
  agencyCapital: 2500,
};

export const NO_LEVERS: Levers = {
  stateLoanAgency: false,
  interestCapAnnual: null,
  stopAtPrincipal: null,
  granary: false,
  famineRelief: false,
  collateralProtections: false,
  endowment: false,
  billOfRights: false,
  statusPricing: false,
};

export type ScenarioId = 'western-han' | 'dynastic-cycle' | 'story';

export interface ScenarioInfo {
  id: ScenarioId;
  name: string;
  short: string;
  description: string;
  defaultYears: number;
}

export const SCENARIOS: ScenarioInfo[] = [
  {
    id: 'western-han',
    name: 'Crisis of the Western Han',
    short: 'Western Han',
    description:
      'Around 9 AD. After generations of unrestrained lending, lenders hold about half the fields and the countryside is restless. Try Wang Mang’s package, or design a better one before revolt.',
    defaultYears: 50,
  },
  {
    id: 'dynastic-cycle',
    name: 'The dynastic cycle',
    short: 'Dynastic cycle',
    description:
      'A new dynasty starts with every family on its own land. Run 300 years through concentration, unrest and renewal. Can any rule set break the cycle without a revolt?',
    defaultYears: 300,
  },
];

export interface CreateOptions {
  years?: number;
  levers?: Partial<Levers>;
  params?: Partial<Params>;
}

function makeFairVillage(seed: string, params: Params): World {
  const rng = seedRng(seed);
  const households: Household[] = [];
  const fields: Field[] = [];
  for (let i = 1; i <= params.households; i++) {
    const nFields = pickWeighted(rng, [
      [1, 10],
      [2, 28],
      [3, 35],
      [4, 20],
      [5, 7],
    ] as [number, number][]);
    const members = Math.max(2, Math.min(8, 2 + nFields + intBetween(rng, -1, 1)));
    const h: Household = {
      id: i,
      name: `Household ${i}`,
      quarter: rand(rng) < 0.5 ? 'east' : 'west',
      members,
      headAge: intBetween(rng, 22, 60),
      grain: members * params.needPerMemberSeason * 4 * 0.55,
      tools: true,
      home: true,
      bondedTo: null,
      grievance: 0.05,
      wellbeing: 0.8,
      wellbeing0: null,
      poorestFifth: false,
      hungrySeasons: 0,
      hungryThisYear: 0,
      produced: [0, 0, 0, 0],
      extracted: [0, 0, 0, 0],
      refusedUntil: 0,
      pausedUntil: -1,
      pendingCost: 0,
      pendingPurpose: null,
      lostFieldSeason: null,
      fields0: nFields,
    };
    households.push(h);
    for (let k = 0; k < nFields; k++) {
      fields.push({ id: fields.length, ownerHousehold: i, ownerOther: null, farmer: i, pledgedTo: null, lostSeason: null });
    }
  }
  return {
    version: 1,
    scenarioId: 'dynastic-cycle',
    scenarioName: 'The dynastic cycle',
    seed,
    season: 0,
    startSeason: 0,
    years: 300,
    params,
    levers: { ...NO_LEVERS },
    rng,
    households,
    fields,
    lenders: [
      { key: 'A', name: 'Lender A', capital: 600, interestEarned: 0, rentEarned: 0, writtenOff: 0 },
      { key: 'B', name: 'Lender B', capital: 500, interestEarned: 0, rentEarned: 0, writtenOff: 0 },
      { key: 'C', name: 'Lender C', capital: 400, interestEarned: 0, rentEarned: 0, writtenOff: 0 },
    ],
    state: { treasury: 2000, granary: 0, mandate: 75, capacity: 50, capture: 0, agencyLent: 0, reliefSpent: 0, reliefSpentYear: 0 },
    endowment: null,
    tallies: [],
    nextTallyNum: 1,
    events: [],
    history: [],
    ruleChanges: [],
    rightsLog: { protectedSeizures: [], freshStartBreaches: [], reliefMisses: [] },
    harvestFactor: 1,
    disasterThisYear: false,
    epidemicThisYear: false,
    organization: 0,
    unrest: 0,
    uprisingOdds: 0,
    dynasty: 1,
    revolts: 0,
    regimeChanges: 0,
    amnestyPremiumUntil: 0,
    pendingConstitution: false,
    milestones: [],
    eerStart: null,
    yearStats: emptyYearStats(1),
    lastYearStats: null,
    recentYearStats: [],
    ended: false,
  };
}

/** Restart the clock so the visible run begins now, keeping the land, debts and ledger. */
function beginVisibleRun(w: World, years: number) {
  w.startSeason = w.season;
  w.years = years;
  w.events = [];
  w.history = [];
  w.ruleChanges = [];
  w.rightsLog = { protectedSeizures: [], freshStartBreaches: [], reliefMisses: [] };
  w.milestones = [];
  w.yearStats = emptyYearStats(1);
  w.lastYearStats = null;
  w.recentYearStats = [];
  w.eerStart = null;
  w.ended = false;
  for (const h of w.households) {
    h.wellbeing0 = null;
    h.lostFieldSeason = null;
  }
  // Conditions already true at the start are part of the back-story, not news.
  const eer = extractionRate(w);
  const d = w.dynasty;
  if (eer >= 0.3) w.milestones.push(`eer30-${d}`);
  if (eer >= 0.5) w.milestones.push(`eer50-${d}`);
  if (landShares(w).lenders >= 0.5) w.milestones.push(`lenders-half-${d}`);
  if (w.households.filter((h) => h.bondedTo).length >= w.households.length * 0.1) w.milestones.push(`bondage-${d}`);
}

export function createWorld(id: ScenarioId, seed: string, opts: CreateOptions = {}): World {
  const params: Params = { ...DEFAULT_PARAMS, ...opts.params };
  if (id === 'dynastic-cycle' || id === 'story') {
    const w = makeFairVillage(seed, params);
    w.scenarioId = id;
    w.scenarioName = id === 'story' ? 'Story: the village of the split tally' : 'The dynastic cycle';
    w.years = opts.years ?? 300;
    Object.assign(w.levers, opts.levers ?? {});
    logEvent(w, 'regime', 'A new dynasty begins. Every family farms its own land', 'good');
    return w;
  }
  // Crisis of the Western Han: generate the back-story, a century of unrestrained lending, then start the run.
  // The back-story is harsher than the default: more failed harvests and no revolts until the run begins.
  const w = makeFairVillage(seed, { ...params, revoltsEnabled: false, disasterChance: 0.16, epidemicChance: 0.07 });
  w.scenarioId = 'western-han';
  w.scenarioName = 'Crisis of the Western Han';
  let guard = 0;
  while (guard++ < 250 * 4) {
    stepSeason(w, { autoConstitution: 'keep' });
    if (w.season % 4 === 0 && w.season >= 60 * 4 && extractionRate(w) >= 0.34) break;
  }
  w.params = { ...params };
  // The countryside is unsettled but not yet organized for revolt.
  w.organization = 0;
  for (const h of w.households) h.grievance *= 0.6;
  const backYears = Math.round(w.season / 4);
  beginVisibleRun(w, opts.years ?? 50);
  Object.assign(w.levers, opts.levers ?? {});
  const share = Math.round(landShares(w).lenders * 100);
  logEvent(
    w,
    'milestone',
    `After ${backYears} years of unrestrained lending, lenders hold ${share}% of the fields and take about ${Math.round(extractionRate(w) * 100)}% of each harvest`,
    'critical',
  );
  return w;
}

/** Deep copy, for forecasts and undo. Worlds are plain data. */
export function cloneWorld(w: World): World {
  return structuredClone(w);
}
