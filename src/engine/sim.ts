// The TallyJibe simulation: one season at a time, every outcome traceable to a rule.
import { between, chance, intBetween, rand } from './rng';
import {
  annualNeed,
  boatsFloated,
  displayYear,
  extractionRate,
  granaryCover,
  householdDebt,
  householdExtraction,
  indexFields,
  isOpen,
  landShares,
  snapshot,
  villageNeedPerSeason,
  type FieldIndex,
} from './metrics';
import { HARVEST_SEASON } from './types';
import type {
  ConstitutionLand,
  Household,
  LenderKey,
  Levers,
  Tally,
  TimelineEvent,
  World,
  YearStats,
} from './types';

export interface StepOptions {
  /** Resolve a successful revolt's constitution automatically (forecasts and tests). */
  autoConstitution?: ConstitutionLand;
}

const PRIVATE: ('A' | 'B' | 'C')[] = ['A', 'B', 'C'];
const MAX_CLOSED_TALLIES = 500;
const REVIEW_SEASONS = 40; // debts expire after ten years under right 6

export function emptyYearStats(year: number): YearStats {
  return {
    year,
    funeralLoans: 0,
    familiesLostLand: 0,
    fieldsLost: 0,
    newBondage: 0,
    childrenSold: 0,
    hungryFamilies: 0,
    reliefCost: 0,
    requests: { east: 0, west: 0 },
    refusals: { east: 0, west: 0 },
    statusMarkedLoans: 0,
    loansIssued: 0,
  };
}

export function logEvent(w: World, kind: TimelineEvent['kind'], text: string, severity: TimelineEvent['severity'] = 'info') {
  w.events.push({ season: w.season, kind, text, severity });
  if (w.events.length > 400) w.events.splice(0, w.events.length - 400);
}

function rightsOn(w: World): boolean {
  return w.levers.billOfRights;
}

/** Interest stops at this multiple of principal, if any rule says so. */
function costLimit(w: World): number | null {
  if (rightsOn(w)) return Math.min(1, w.levers.stopAtPrincipal ?? 1);
  return w.levers.stopAtPrincipal;
}

function capMonthly(w: World): number | null {
  return w.levers.interestCapAnnual == null ? null : w.levers.interestCapAnnual / 12;
}

function mayTakeTools(w: World): boolean {
  return !w.levers.collateralProtections && !rightsOn(w);
}

function mayTakeLabor(w: World): boolean {
  return w.params.harshCollateral && !w.levers.collateralProtections && !rightsOn(w);
}

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

// ---------------------------------------------------------------- tallies

function newTally(
  w: World,
  h: Household,
  lender: LenderKey,
  amount: number,
  rateMonthly: number,
  compound: boolean,
  purpose: string,
  collateral: string[],
  pledgedFields: number[],
  graceSeasons = 0,
): Tally {
  const num = w.nextTallyNum++;
  const reliefRights: string[] = [];
  if (w.levers.famineRelief || rightsOn(w)) reliefRights.push('Payments pause when a harvest fails');
  if (rightsOn(w)) reliefRights.push('Payments pause after a death or serious illness');
  const t: Tally = {
    id: `T-${String(num).padStart(4, '0')}`,
    borrower: h.id,
    lender,
    purpose,
    issued: w.season,
    unit: 'bu',
    principal: round1(amount),
    rateMonthly,
    compound,
    graceSeasons,
    costLimitMultiple: costLimit(w),
    collateral,
    pledgedFields,
    reliefRights,
    inheritance: rightsOn(w) ? 'never' : 'heirs',
    aiDisclosure: 'None (historical mode)',
    interestCharged: 0,
    principalOutstanding: round1(amount),
    interestOutstanding: 0,
    paid: 0,
    overdueHarvests: 0,
    pausedUntil: -1,
    status: 'active',
    receipts: [],
    closedSeason: null,
    lastFitCheck: null,
    lenderAlteration: null,
  };
  for (const fid of pledgedFields) w.fields[fid].pledgedTo = t.id;
  w.tallies.push(t);
  w.yearStats.loansIssued++;
  return t;
}

function closeTally(w: World, t: Tally, status: Tally['status'], note: string) {
  t.status = status;
  t.closedSeason = w.season;
  for (const fid of t.pledgedFields) if (w.fields[fid].pledgedTo === t.id) w.fields[fid].pledgedTo = null;
  t.receipts.push({ season: w.season, amount: 0, note });
}

function pruneTallies(w: World) {
  const closed = w.tallies.filter((t) => !isOpen(t));
  if (closed.length <= MAX_CLOSED_TALLIES) return;
  const drop = new Set(
    closed
      .sort((a, b) => (a.closedSeason ?? 0) - (b.closedSeason ?? 0))
      .slice(0, closed.length - MAX_CLOSED_TALLIES)
      .map((t) => t.id),
  );
  w.tallies = w.tallies.filter((t) => !drop.has(t.id));
}

/** Credit a payment to a lender's books. Returns the interest part. */
function receive(w: World, t: Tally, amount: number, note: string): number {
  if (amount <= 0) return 0;
  const toInterest = Math.min(amount, t.interestOutstanding);
  const toPrincipal = Math.min(amount - toInterest, t.principalOutstanding);
  t.interestOutstanding -= toInterest;
  t.principalOutstanding -= toPrincipal;
  const paid = toInterest + toPrincipal;
  t.paid += paid;
  t.receipts.push({ season: w.season, amount: round1(paid), note });
  if (t.receipts.length > 40) t.receipts.splice(1, t.receipts.length - 40);
  if (t.lender === 'temple' && w.endowment) {
    w.endowment.pool += toInterest;
    w.endowment.cash += toPrincipal;
  } else if (t.lender === 'agency') {
    w.state.treasury += paid;
    w.state.agencyLent = Math.max(0, w.state.agencyLent - toPrincipal);
  } else if (t.lender === 'granary') {
    w.state.granary += paid;
  } else {
    const l = w.lenders.find((x) => x.key === t.lender)!;
    l.capital += paid;
    l.interestEarned += toInterest;
  }
  return toInterest;
}

function balance(t: Tally): number {
  return t.principalOutstanding + t.interestOutstanding;
}

// ---------------------------------------------------------------- credit

interface Offer {
  lender: LenderKey;
  rate: number;
  compound: boolean;
  grace: number;
  collateral: string[];
  pledged: number[];
  statusMarkup: number;
  label: number; // effective cost for ranking
}

function unpledgedOwned(w: World, idx: FieldIndex, h: Household): number[] {
  return idx.owned[h.id - 1].filter((fid) => w.fields[fid].pledgedTo == null);
}

function lenderShareOfLoans(w: World): Record<'A' | 'B' | 'C', number> {
  const totals = { A: 0, B: 0, C: 0 };
  let all = 0;
  for (const t of w.tallies) {
    if (!isOpen(t) || !(t.lender in totals)) continue;
    const b = balance(t);
    totals[t.lender as 'A' | 'B' | 'C'] += b;
    all += b;
  }
  if (all === 0) return { A: 1 / 3, B: 1 / 3, C: 1 / 3 };
  return { A: totals.A / all, B: totals.B / all, C: totals.C / all };
}

function riskScore(w: World, idx: FieldIndex, h: Household): number {
  const debt = householdDebt(w, h.id);
  const income = Math.max(4, idx.farmed[h.id - 1].length * w.params.fieldYield * 0.6 + h.members * w.params.laborPerMemberSeason * 4);
  let r = Math.min(1, debt / income);
  if (unpledgedOwned(w, idx, h).length === 0) r += 0.4;
  return Math.min(1, r);
}

function privateOffer(
  w: World,
  idx: FieldIndex,
  h: Household,
  key: 'A' | 'B' | 'C',
  amount: number,
  shares: Record<'A' | 'B' | 'C', number>,
): Offer | null {
  const lender = w.lenders.find((l) => l.key === key)!;
  if (lender.capital < amount) return null;
  const p = w.params;
  const risk = riskScore(w, idx, h);
  const marketPower = Math.max(0, shares[key] - 1 / 3) / (2 / 3);
  let rate = p.lenderBaseRateMonthly + p.lenderRiskPremiumMonthly * risk + p.lenderMarketPowerMonthly * marketPower;
  if (w.amnestyPremiumUntil > w.season) rate += 0.01;
  let statusMarkup = 0;
  if (w.levers.statusPricing && !rightsOn(w) && h.quarter === 'west') {
    statusMarkup = 0.01;
    rate += statusMarkup;
  }
  const cap = capMonthly(w);
  if (cap != null && rate > cap) {
    // Under a cap, lenders still lend to safe borrowers at the cap and turn the rest away.
    if (risk > 0.35) return null;
    rate = cap;
  }
  // Collateral: fields first. Under right 2 a family's last field can't be taken, so it doesn't count.
  const free = unpledgedOwned(w, idx, h);
  const owned = idx.owned[h.id - 1].length;
  const pledgeable = rightsOn(w) ? free.slice(0, Math.max(0, Math.min(free.length, owned - 1))) : free;
  const needed = Math.ceil(amount / p.bushelsPerPledgedField);
  const pledged = pledgeable.slice(0, needed);
  const collateral: string[] = [];
  if (pledged.length) collateral.push(`${pledged.length} field${pledged.length > 1 ? 's' : ''}`);
  const uncovered = amount - pledged.length * p.bushelsPerPledgedField;
  if (uncovered > 5) {
    if (h.tools && mayTakeTools(w)) collateral.push('tools');
    if (mayTakeLabor(w)) collateral.push('family labor');
    if (collateral.length === 0 || (collateral.length === 1 && pledged.length === 0 && uncovered > 15 && !mayTakeLabor(w))) {
      return null;
    }
  }
  if (collateral.length === 0) collateral.push('the coming harvest');
  return { lender: key, rate, compound: true, grace: 0, collateral, pledged, statusMarkup, label: rate };
}

function publicOffers(w: World, amount: number, purpose: string): Offer[] {
  const offers: Offer[] = [];
  const emergency = purpose === 'Funeral' || purpose === 'Hunger' || purpose === 'Illness' || purpose === 'Flood relief';
  if (w.levers.granary && w.state.granary >= amount && (purpose === 'Hunger' || purpose === 'Flood relief')) {
    offers.push({ lender: 'granary', rate: 0.01, compound: false, grace: 0, collateral: ['the coming harvest'], pledged: [], statusMarkup: 0, label: 0.01 });
  }
  if (
    w.levers.stateLoanAgency &&
    w.state.treasury > amount + 200 &&
    w.state.agencyLent + amount <= w.params.agencyCapital
  ) {
    offers.push({
      lender: 'agency',
      rate: 0.1 / 12,
      compound: false,
      grace: emergency ? 1 : 0,
      collateral: ['the coming harvest'],
      pledged: [],
      statusMarkup: 0,
      label: emergency ? 0 : 0.1 / 12,
    });
  }
  if (w.levers.endowment && w.endowment && w.endowment.cash >= amount) {
    const r = w.endowment.rateAnnual / 12;
    offers.push({ lender: 'temple', rate: r, compound: false, grace: 0, collateral: ['the coming harvest'], pledged: [], statusMarkup: 0, label: r });
  }
  return offers;
}

/** Borrow from the cheapest source a family can reach. Returns the tally or null. */
export function borrow(
  w: World,
  idx: FieldIndex,
  h: Household,
  amount: number,
  purpose: string,
  only?: LenderKey,
): Tally | null {
  if (h.bondedTo && !only) return null;
  amount = Math.ceil(amount);
  const offers: Offer[] = [];
  for (const o of publicOffers(w, amount, purpose)) if (!only || o.lender === only) offers.push(o);
  const privateAllowed = w.season >= h.refusedUntil || only;
  if (privateAllowed) {
    const shares = lenderShareOfLoans(w);
    w.yearStats.requests[h.quarter]++;
    let any = false;
    for (const key of PRIVATE) {
      if (only && only !== key) continue;
      const o = privateOffer(w, idx, h, key, amount, shares);
      if (o) {
        offers.push(o);
        any = true;
      }
    }
    if (!any) w.yearStats.refusals[h.quarter]++;
  }
  if (offers.length === 0) return null;
  // Cheapest first; among equal private offers, the lender with the most capital.
  offers.sort((a, b) => a.label - b.label || capitalOf(w, b.lender) - capitalOf(w, a.lender));
  const o = offers[0];
  if (o.lender === 'granary') w.state.granary -= amount;
  else if (o.lender === 'agency') {
    w.state.treasury -= amount;
    w.state.agencyLent += amount;
  } else if (o.lender === 'temple') w.endowment!.cash -= amount;
  else w.lenders.find((l) => l.key === o.lender)!.capital -= amount;
  if (o.statusMarkup > 0) w.yearStats.statusMarkedLoans++;
  if (purpose === 'Funeral') w.yearStats.funeralLoans++;
  h.grain += amount;
  return newTally(w, h, o.lender, amount, o.rate, o.compound, purpose, o.collateral, o.pledged, o.grace);
}

/** Make a loan on stated terms (used by Story mode, where the player picks the lender). */
export function makeLoan(
  w: World,
  h: Household,
  lender: LenderKey,
  amount: number,
  rateMonthly: number,
  compound: boolean,
  purpose: string,
  pledgeCount: number,
): Tally {
  const idx = indexFields(w);
  const pledged = unpledgedOwned(w, idx, h).slice(0, pledgeCount);
  const collateral = pledged.length ? [`${pledged.length} field${pledged.length > 1 ? 's' : ''}`] : ['the coming harvest'];
  if (lender === 'temple' && w.endowment) w.endowment.cash -= amount;
  else if (lender === 'agency') {
    w.state.treasury -= amount;
    w.state.agencyLent += amount;
  } else if (lender === 'granary') w.state.granary -= amount;
  else w.lenders.find((l) => l.key === lender)!.capital -= amount;
  h.grain += amount;
  return newTally(w, h, lender, amount, rateMonthly, compound, purpose, collateral, pledged);
}

/** Sell one field to a lender at the distress price (Story mode). */
export function sellField(w: World, h: Household): number {
  const idx = indexFields(w);
  const before = h.grain;
  distressSale(w, idx, h);
  return h.grain - before;
}

function capitalOf(w: World, key: LenderKey): number {
  const l = w.lenders.find((x) => x.key === key);
  return l ? l.capital : 0;
}

/** Sell a field to whichever lender has the most capital. */
function distressSale(w: World, idx: FieldIndex, h: Household): boolean {
  const free = unpledgedOwned(w, idx, h);
  if (free.length === 0) return false;
  const buyer = [...w.lenders].sort((a, b) => b.capital - a.capital)[0];
  const price = w.params.distressLandPrice * (w.disasterThisYear ? 0.7 : 1);
  if (buyer.capital < price) return false;
  const fid = free[free.length - 1];
  const f = w.fields[fid];
  f.ownerHousehold = null;
  f.ownerOther = buyer.key;
  f.lostSeason = w.season;
  buyer.capital -= price;
  h.grain += price;
  h.lostFieldSeason = w.season;
  idx.owned[h.id - 1] = idx.owned[h.id - 1].filter((x) => x !== fid);
  w.yearStats.fieldsLost++;
  return true;
}

// ---------------------------------------------------------------- the season

function beginYear(w: World) {
  const p = w.params;
  if (w.season > w.startSeason || w.yearStats.year !== displayYear(w)) {
    w.lastYearStats = w.yearStats;
    w.recentYearStats.push(w.yearStats);
    if (w.recentYearStats.length > 5) w.recentYearStats.shift();
  }
  w.yearStats = emptyYearStats(displayYear(w));
  // Harvest outlook for the year.
  // Droughts and floods often last more than one year.
  w.disasterThisYear = chance(w.rng, w.disasterThisYear ? 0.4 : p.disasterChance);
  w.epidemicThisYear = chance(w.rng, p.epidemicChance);
  w.harvestFactor = w.disasterThisYear ? between(w.rng, 0.5, 0.68) : Math.max(0.75, Math.min(1.2, 1 + 0.08 * (rand(w.rng) * 2 - 1)));
  if (w.disasterThisYear) {
    logEvent(w, 'shock', rand(w.rng) < 0.5 ? 'A drought cuts the harvest' : 'A flood cuts the harvest by a third or more', 'warn');
  }
  if (w.epidemicThisYear) logEvent(w, 'shock', 'An epidemic sweeps the county', 'warn');
  if (chance(w.rng, p.raidChance)) {
    w.state.treasury -= 400;
    w.state.capacity = Math.max(0, w.state.capacity - 6);
    w.harvestFactor = Math.max(0.4, w.harvestFactor - 0.08);
    logEvent(w, 'shock', 'A frontier raid drains the treasury and the fields', 'warn');
  }
  // Aging and deaths.
  for (const h of w.households) {
    h.headAge++;
    let pDeath = 0.012 + (h.headAge > 50 ? 0.04 : 0) + (h.headAge > 62 ? 0.12 : 0) + (w.epidemicThisYear ? 0.05 : 0);
    if (h.hungrySeasons > 1) pDeath += 0.03;
    if (chance(w.rng, pDeath)) {
      h.pendingCost += p.funeralCost;
      h.pendingPurpose = 'Funeral';
      succession(w, h);
    }
    if (chance(w.rng, w.epidemicThisYear ? 0.12 : 0.03)) {
      h.pendingCost += 6;
      h.pendingPurpose = h.pendingPurpose ?? 'Illness';
      if (rightsOn(w)) pauseHousehold(w, h, 2);
    }
    if (h.members < 8 && h.hungrySeasons === 0 && chance(w.rng, 0.03 + (h.wellbeing > 0.6 ? 0.03 : 0))) h.members++;
    // Bonded families sometimes win release: kin redeem them, or they flee.
    if (h.bondedTo && chance(w.rng, 0.1)) releaseBondage(w, h);
    h.hungryThisYear = 0;
  }
}

function releaseBondage(w: World, h: Household) {
  const key = h.bondedTo;
  h.bondedTo = null;
  for (const t of w.tallies) {
    if (t.borrower === h.id && isOpen(t) && t.lender === key) {
      const l = w.lenders.find((x) => x.key === key);
      if (l) l.writtenOff += balance(t);
      t.principalOutstanding = 0;
      t.interestOutstanding = 0;
      closeTally(w, t, 'forgiven', 'Bondage ended; kin redeemed the family or it fled');
    }
  }
}

function succession(w: World, h: Household) {
  h.headAge = intBetween(w.rng, 24, 36);
  h.members = Math.max(2, h.members - 1);
  const open = w.tallies.filter((t) => t.borrower === h.id && isOpen(t));
  if (open.length === 0) return;
  if (rightsOn(w)) {
    for (const t of open) {
      writeOff(w, t, 'Debt died with the borrower (right 6)');
      t.status = 'forgiven';
    }
    if (rightsOn(w)) pauseHousehold(w, h, 2);
  } else {
    w.rightsLog.freshStartBreaches.push({ season: w.season, what: 'Debt passed to heirs', household: h.id });
  }
}

function pauseHousehold(w: World, h: Household, seasons: number) {
  h.pausedUntil = Math.max(h.pausedUntil, w.season + seasons);
  for (const t of w.tallies) {
    if (t.borrower === h.id && isOpen(t)) {
      t.pausedUntil = Math.max(t.pausedUntil, w.season + seasons);
      if (t.status === 'active') t.status = 'paused';
    }
  }
}

function writeOff(w: World, t: Tally, note: string) {
  const b = balance(t);
  if (t.lender === 'temple' && w.endowment) {
    const fromPool = Math.min(w.endowment.pool, t.principalOutstanding);
    w.endowment.pool -= fromPool;
    w.endowment.cash += fromPool; // the principal is made whole from interest first
    w.endowment.principal -= t.principalOutstanding - fromPool;
  } else if (t.lender === 'agency') {
    w.state.agencyLent = Math.max(0, w.state.agencyLent - t.principalOutstanding);
    w.state.reliefSpent += t.principalOutstanding;
    w.yearStats.reliefCost += t.principalOutstanding;
  } else if (t.lender === 'granary') {
    w.state.reliefSpent += t.principalOutstanding;
    w.yearStats.reliefCost += t.principalOutstanding;
  } else {
    const l = w.lenders.find((x) => x.key === t.lender);
    if (l) l.writtenOff += b;
  }
  t.principalOutstanding = 0;
  t.interestOutstanding = 0;
  closeTally(w, t, 'written-off', note);
}

function harvestIncome(w: World) {
  const p = w.params;
  const harvest = w.season % 4 === HARVEST_SEASON;
  const slot = w.season % 4;
  for (const h of w.households) {
    h.produced[slot] = 0;
    h.extracted[slot] = 0;
  }
  const idxLocal = indexFields(w);
  for (const h of w.households) {
    // Crafts and hired work. Families with more hands than land earn more of it.
    // Crafts and hired work. Landless families hire out on the estates.
    const landless = idxLocal.farmed[h.id - 1].length === 0;
    const labor = h.members * p.laborPerMemberSeason * (landless ? 2.5 : 1);
    h.produced[w.season % 4] += labor;
    if (h.bondedTo) {
      // A bonded family's labor belongs to its creditor.
      h.extracted[slot] += labor;
      creditLender(w, h.bondedTo, labor);
    } else {
      h.grain += labor;
    }
  }
  if (!harvest) return;
  for (const f of w.fields) {
    const h = w.households[f.farmer - 1];
    const out = p.fieldYield * w.harvestFactor * (h.tools ? 1 : 0.6) * (0.92 + 0.16 * ((f.id * 7919) % 100) / 100);
    h.produced[slot] += out;
    let keep = out;
    if (f.ownerHousehold === h.id) {
      // As lenders capture officials and evade tax, the burden shifts onto families who still own land.
      const tax = out * p.taxShare * (1 + 3 * w.state.capture);
      w.state.treasury += tax;
      h.extracted[slot] += tax;
      keep -= tax;
    } else {
      const rent = out * p.rentShare;
      h.extracted[slot] += rent;
      keep -= rent;
      const owner = f.ownerOther;
      if (owner === 'temple' && w.endowment) w.endowment.pool += rent;
      else if (owner === 'state' || owner === 'temple') w.state.treasury += rent;
      else if (f.ownerHousehold != null) w.households[f.ownerHousehold - 1].grain += rent;
      else if (owner) {
        const l = w.lenders.find((x) => x.key === owner)!;
        // Lenders owe tax on their land, but evade it as they capture officials.
        const tax = out * p.taxShare * (1 - w.state.capture);
        w.state.treasury += tax;
        l.capital += rent - tax;
        l.rentEarned += rent;
      }
    }
    h.grain += keep;
  }
}

function creditLender(w: World, key: LenderKey, amount: number) {
  const l = w.lenders.find((x) => x.key === key);
  if (l) l.capital += amount;
}

function payDebts(w: World) {
  const slot = w.season % 4;
  const byHousehold = new Map<number, Tally[]>();
  for (const t of w.tallies) {
    if (!isOpen(t)) continue;
    if (!byHousehold.has(t.borrower)) byHousehold.set(t.borrower, []);
    byHousehold.get(t.borrower)!.push(t);
  }
  for (const [hid, list] of byHousehold) {
    const h = w.households[hid - 1];
    const reserve = h.bondedTo ? annualNeed(w, h) * 0.6 : annualNeed(w, h) * 0.5;
    list.sort((a, b) => a.issued - b.issued);
    for (const t of list) {
      if (t.pausedUntil > w.season) continue;
      const due = balance(t);
      const available = Math.max(0, h.grain - reserve);
      const pay = Math.min(due, available);
      h.grain -= pay;
      const interestPart = receive(w, t, pay, pay >= due - 0.05 ? 'Paid in full at harvest' : 'Part payment at harvest');
      h.extracted[slot] += interestPart;
      if (rightsOn(w) === false && w.season - t.issued > REVIEW_SEASONS && pay > 0 && PRIVATE.includes(t.lender as 'A')) {
        w.rightsLog.freshStartBreaches.push({ season: w.season, what: 'Collected after ten years', household: h.id });
      }
      if (balance(t) <= 0.05) {
        closeTally(w, t, 'repaid', 'Repaid. Both halves rent and closed');
        if (h.bondedTo === t.lender && !list.some((x) => x !== t && isOpen(x) && x.lender === h.bondedTo)) h.bondedTo = null;
      } else {
        t.overdueHarvests++;
        t.status = 'overdue';
      }
    }
  }
}

function accrueInterest(w: World) {
  const cap = capMonthly(w);
  const limit = costLimit(w);
  for (const t of w.tallies) {
    if (!isOpen(t)) continue;
    if (t.pausedUntil > w.season) continue;
    // A bonded family's labor stands in for interest on what it owes its creditor.
    if (w.households[t.borrower - 1].bondedTo === t.lender) continue;
    if (t.status === 'paused') t.status = t.overdueHarvests > 0 ? 'overdue' : 'active';
    if (w.season - t.issued < t.graceSeasons) continue;
    let r = t.rateMonthly;
    if (cap != null) r = Math.min(r, cap);
    let add = t.compound ? balance(t) * (Math.pow(1 + r, 3) - 1) : t.principalOutstanding * r * 3;
    const lim = t.costLimitMultiple != null ? Math.min(t.costLimitMultiple, limit ?? Infinity) : limit;
    if (lim != null) add = Math.min(add, Math.max(0, lim * t.principal - t.interestCharged));
    t.interestCharged += add;
    t.interestOutstanding += add;
  }
}

function foreclose(w: World, idx: FieldIndex) {
  const p = w.params;
  for (const t of w.tallies) {
    if (!isOpen(t) || t.pausedUntil > w.season) continue;
    const h = w.households[t.borrower - 1];
    if (t.lender === 'temple' || t.lender === 'agency' || t.lender === 'granary') {
      if (t.overdueHarvests >= 3) writeOff(w, t, 'Written off; nothing was seized');
      continue;
    }
    if (t.overdueHarvests < p.harvestsBeforeForeclosure) continue;
    if (h.bondedTo === t.lender) continue; // already working it off
    let lostLand = false;
    // The pledged fields go first, then the lender forces the sale of other unpledged land.
    const others = idx.owned[h.id - 1].filter((fid) => w.fields[fid].pledgedTo == null && !t.pledgedFields.includes(fid));
    for (const fid of [...t.pledgedFields, ...others]) {
      if (balance(t) <= 0.05) break;
      const f = w.fields[fid];
      if (f.ownerHousehold !== h.id || (f.pledgedTo != null && f.pledgedTo !== t.id)) continue;
      if (rightsOn(w) && idx.owned[h.id - 1].length <= 1) continue; // right 2: the last field stays
      f.ownerHousehold = null;
      f.ownerOther = t.lender as 'A' | 'B' | 'C';
      f.pledgedTo = null;
      f.lostSeason = w.season;
      idx.owned[h.id - 1] = idx.owned[h.id - 1].filter((x) => x !== fid);
      const value = p.distressLandPrice;
      const toInterest = Math.min(value, t.interestOutstanding);
      t.interestOutstanding -= toInterest;
      t.principalOutstanding = Math.max(0, t.principalOutstanding - (value - toInterest));
      t.receipts.push({ season: w.season, amount: value, note: `Field ${fid + 1} seized` });
      w.yearStats.fieldsLost++;
      lostLand = true;
    }
    if (lostLand) {
      h.lostFieldSeason = w.season;
      w.yearStats.familiesLostLand++;
    }
    if (balance(t) > 0.05 && h.tools && mayTakeTools(w) && t.collateral.includes('tools')) {
      h.tools = false;
      t.receipts.push({ season: w.season, amount: 5, note: 'Tools seized' });
      t.interestOutstanding = Math.max(0, t.interestOutstanding - 5);
      w.rightsLog.protectedSeizures.push({ season: w.season, item: 'tools', household: h.id });
    }
    if (balance(t) > 0.05 && mayTakeLabor(w) && !h.bondedTo && idx.owned[h.id - 1].length === 0) {
      h.bondedTo = t.lender;
      w.yearStats.newBondage++;
      t.receipts.push({ season: w.season, amount: 0, note: 'Family taken into bondage; its labor replaces interest' });
      w.rightsLog.protectedSeizures.push({ season: w.season, item: 'family labor', household: h.id });
      continue;
    }
    if (balance(t) <= 0.05) {
      t.principalOutstanding = 0;
      t.interestOutstanding = 0;
      closeTally(w, t, 'seized', 'Closed by seizure');
    } else if (!lostLand) {
      writeOff(w, t, 'Nothing left that may be seized; written off');
      h.refusedUntil = w.season + 12;
    }
  }
}

function meetNeeds(w: World, idx: FieldIndex) {
  const p = w.params;
  for (const h of w.households) {
    const need = h.members * p.needPerMemberSeason;
    const cost = h.pendingCost;
    let short = need + cost - h.grain;
    if (short > 0 && !h.bondedTo) {
      const purpose = cost > 0 ? h.pendingPurpose ?? 'Funeral' : w.disasterThisYear ? 'Flood relief' : 'Hunger';
      const t = borrow(w, idx, h, short + (cost > 0 ? 0 : need * 0.5), purpose);
      if (!t) {
        while (h.grain < need + cost && distressSale(w, idx, h)) {
          /* sell field after field */
        }
      }
    }
    if (cost > 0) {
      const spend = Math.min(cost, Math.max(0, h.grain - need * 0.5));
      h.grain -= spend;
      h.pendingCost = 0;
      h.pendingPurpose = null;
      if (spend < cost) h.grievance = Math.min(1, h.grievance + 0.04); // a smaller funeral than custom demands
    }
    short = need - h.grain;
    if (short > 0.5) {
      // Hunger. Under the harshest rules, a desperate bonded family may sell a child.
      h.grain = 0;
      h.hungrySeasons++;
      h.hungryThisYear++;
      if (h.hungryThisYear === 1) w.yearStats.hungryFamilies++;
      if (h.bondedTo && mayTakeLabor(w) && h.members > 3 && chance(w.rng, 0.15)) {
        h.members--;
        h.grain += 8;
        w.yearStats.childrenSold++;
        h.grievance = Math.min(1, h.grievance + 0.2);
        w.rightsLog.protectedSeizures.push({ season: w.season, item: 'a child sold into service', household: h.id });
      }
      if (h.hungrySeasons >= 2 && h.members > 1 && chance(w.rng, 0.2)) h.members--;
    } else {
      h.grain -= need;
      h.hungrySeasons = 0;
    }
  }
}

function afterHarvest(w: World, idx: FieldIndex) {
  const p = w.params;
  const isFirstHarvest = w.season === w.startSeason + HARVEST_SEASON;
  // Families spend what they hold above a year's reserve.
  for (const h of w.households) {
    const target = annualNeed(w, h) * 0.9;
    if (h.grain > target) h.grain = target;
  }
  // Endowment purposes.
  let schoolFunded = false;
  if (w.endowment) {
    const e = w.endowment;
    for (const h of w.households) {
      if (h.hungryThisYear > 0 && e.pool >= 4) {
        e.pool -= 4;
        h.grain += 4;
        e.mealsFunded += 4;
      }
    }
    if (e.pool >= 40) {
      e.pool -= 40;
      e.schoolSeasonsFunded++;
      schoolFunded = true;
    }
  }
  // Wellbeing at harvest.
  const debts = new Map<number, number>();
  for (const t of w.tallies) if (isOpen(t)) debts.set(t.borrower, (debts.get(t.borrower) ?? 0) + balance(t));
  for (const h of w.households) {
    const i = h.id - 1;
    const need = annualNeed(w, h);
    const food = Math.max(0, Math.min(1, h.grain / need) - 0.15 * h.hungryThisYear);
    const farmed = idx.farmed[i].length;
    const land = farmed > 0 ? idx.owned[i].length / farmed : 0;
    const income = Math.max(4, farmed * p.fieldYield * 0.7 + h.members * p.laborPerMemberSeason * 4);
    const debtScore = 1 - Math.min(1, (debts.get(h.id) ?? 0) / income);
    let x = 0.4 * food + 0.35 * Math.min(1, land) + 0.25 * debtScore - (h.bondedTo ? 0.3 : 0) + (schoolFunded ? 0.02 : 0);
    x = Math.max(0, Math.min(1, x));
    // Smoothed, so one bad harvest doesn't swing the index.
    h.wellbeing = isFirstHarvest || h.wellbeing0 == null ? x : 0.55 * h.wellbeing + 0.45 * x;
    if (isFirstHarvest) h.wellbeing0 = x;
  }
  if (isFirstHarvest) {
    const sorted = [...w.households].sort((a, b) => a.wellbeing - b.wellbeing || a.id - b.id);
    const n = Math.round(sorted.length / 5);
    sorted.forEach((h, k) => (h.poorestFifth = k < n));
    w.eerStart = extractionRate(w);
  }
  // A lender's half may be quietly altered where officials look away.
  if (!rightsOn(w)) {
    for (const t of w.tallies) {
      if (t.status === 'overdue' && !t.lenderAlteration && PRIVATE.includes(t.lender as 'A') && chance(w.rng, 0.004 + 0.01 * w.state.capture)) {
        t.lenderAlteration = { field: 'principal', value: round1(t.principal * 1.25) };
      }
    }
  }
}

function disasterRelief(w: World) {
  if (!w.disasterThisYear) return;
  const affected = w.households.filter((h) => h.grain < annualNeed(w, h) * 0.5 || householdDebt(w, h.id) > 0);
  if (w.levers.famineRelief || rightsOn(w)) {
    let spent = 0;
    for (const h of affected) {
      pauseHousehold(w, h, 4);
      const gap = Math.min(8, Math.max(0, annualNeed(w, h) * 0.5 - h.grain));
      if (gap <= 0) continue;
      if (w.state.granary >= gap) w.state.granary -= gap;
      else if (w.state.treasury > gap) {
        w.state.treasury -= gap;
        spent += gap;
      } else continue;
      h.grain += gap;
      h.grievance = Math.max(0, h.grievance - 0.05);
    }
    w.state.reliefSpent += spent;
    w.yearStats.reliefCost += spent;
    w.state.mandate = Math.min(100, w.state.mandate + 4);
    logEvent(w, 'reform', `Famine relief pauses payments for ${affected.length} families and hands out grain`, 'good');
  } else if (affected.length > 0) {
    w.rightsLog.reliefMisses.push({ season: w.season, households: affected.length });
  }
}

function runGranary(w: World) {
  const s = w.state;
  s.granary *= 0.985; // spoilage
  if (!w.levers.granary) return;
  if (w.season % 4 !== HARVEST_SEASON) return;
  const target = villageNeedPerSeason(w) * 1.0;
  if (w.harvestFactor >= 0.95 && s.granary < target) {
    const buy = Math.max(0, Math.min(target - s.granary, target * 0.5, s.treasury - 300));
    s.treasury -= buy;
    s.granary += buy;
  }
}

function updateGrievance(w: World, lenderShare: number) {
  const tol = w.params.grievanceTolerance;
  // Families with fair public credit (agency, granary, temple) feel the state is on their side.
  const publicHelp = new Set<number>();
  for (const t of w.tallies) {
    if (isOpen(t) && (t.lender === 'agency' || t.lender === 'granary' || t.lender === 'temple')) publicHelp.add(t.borrower);
  }
  for (const h of w.households) {
    let g = h.grievance;
    g += 0.07 * Math.max(0, householdExtraction(h) - tol);
    if (h.lostFieldSeason === w.season) g += 0.12;
    if (h.bondedTo) g += 0.025;
    if (h.hungrySeasons > 0) g += 0.05;
    g += 0.015 * Math.max(0, lenderShare - 0.3);
    if (h.pausedUntil > w.season) g -= 0.03;
    if (publicHelp.has(h.id)) g -= 0.03;
    // Grievance fades faster under a government people trust.
    g -= 0.008 + 0.025 * (w.state.mandate / 100);
    h.grievance = Math.max(0, Math.min(1, g));
  }
}

function updateState(w: World, eer: number, lenderShare: number) {
  const s = w.state;
  const p = w.params;
  // Lenders live off their capital above a working stock.
  for (const l of w.lenders) if (l.capital > 1500) l.capital -= (l.capital - 1500) * 0.03;
  s.treasury += p.stateAllocationPerSeason - p.adminCostPerSeason;
  if (s.treasury > 4000) s.treasury -= (s.treasury - 4000) * 0.1; // surplus remitted to the capital
  const hungry = w.households.filter((h) => h.hungrySeasons > 0).length / w.households.length;
  const lostLastYear = w.recentYearStats.length ? w.recentYearStats[w.recentYearStats.length - 1].fieldsLost : 0;
  const foreclosureRate = Math.max(w.yearStats.fieldsLost, lostLastYear) / Math.max(1, w.fields.length);
  const target =
    75 -
    70 * Math.max(0, eer - 0.08) -
    40 * hungry -
    150 * foreclosureRate +
    8 * Math.min(1, granaryCover(w)) -
    20 * s.capture +
    (w.levers.billOfRights ? 4 : 0);
  s.mandate = Math.max(0, Math.min(100, s.mandate + 0.06 * (target - s.mandate)));
  if (s.treasury < 0) s.mandate = Math.max(0, s.mandate - 1.5);
  const capTarget = 15 + 55 * Math.max(0, Math.min(1, s.treasury / 4000));
  s.capacity = Math.max(0, Math.min(100, s.capacity + 0.05 * (capTarget - s.capacity)));
  s.capture = Math.max(0, Math.min(1, s.capture + 0.03 * (Math.min(1, 1.2 * lenderShare) - s.capture)));
}

function updateUnrest(w: World, opts: StepOptions) {
  const aggrieved = w.households.filter((h) => h.grievance > 0.5).length / w.households.length;
  if (aggrieved > 0.3) w.organization = Math.min(1, w.organization + 0.02);
  else w.organization = Math.max(0, w.organization - 0.01);
  w.unrest = aggrieved * (0.6 + 0.4 * w.organization);
  const s = w.state;
  const threshold = 0.25 + (0.35 * s.mandate) / 100 + (0.2 * s.capacity) / 100;
  w.uprisingOdds = w.params.revoltsEnabled ? Math.max(0, Math.min(0.4, 0.6 * (w.unrest - threshold))) : 0;
  const key = `unrest-${w.dynasty}`;
  if (w.unrest > 0.7 && !w.milestones.includes(key)) {
    w.milestones.push(key);
    logEvent(w, 'milestone', 'Unrest passes 0.7: a commission of inquiry is advised', 'critical');
  }
  if (w.uprisingOdds > 0 && chance(w.rng, w.uprisingOdds)) uprising(w, opts);
}

function uprising(w: World, opts: StepOptions) {
  w.revolts++;
  const s = w.state;
  const pSuccess = w.unrest / (w.unrest + (0.8 * s.capacity) / 100 + (0.3 * s.mandate) / 100);
  if (!chance(w.rng, pSuccess)) {
    s.mandate = Math.max(0, s.mandate - 8);
    s.capacity = Math.max(0, s.capacity - 10);
    w.organization *= 0.4;
    for (const h of w.households) {
      h.grievance = Math.max(0, h.grievance - 0.12);
      if (h.grievance > 0.4 && h.members > 2 && chance(w.rng, 0.15)) h.members--;
    }
    logEvent(w, 'revolt', 'An uprising is put down by force', 'critical');
    return;
  }
  // The dynasty falls. The new order cancels debts and frees the bonded.
  w.regimeChanges++;
  w.dynasty++;
  for (const t of w.tallies) {
    if (!isOpen(t)) continue;
    const l = w.lenders.find((x) => x.key === t.lender);
    if (l) l.writtenOff += balance(t);
    t.principalOutstanding = 0;
    t.interestOutstanding = 0;
    closeTally(w, t, 'forgiven', 'Cancelled by the new order');
  }
  for (const h of w.households) {
    h.bondedTo = null;
    h.grievance *= 0.3;
    h.refusedUntil = 0;
  }
  for (const l of w.lenders) l.capital *= 0.4;
  // Revolt is costly: lives, stores and the year's harvest are lost.
  for (const h of w.households) {
    h.grain *= 0.5;
    if (h.members > 2 && chance(w.rng, 0.3)) h.members--;
  }
  w.harvestFactor *= 0.6;
  s.mandate = 80;
  s.capacity = 25;
  s.treasury = 800;
  s.granary = 0;
  s.capture = 0;
  s.agencyLent = 0;
  w.organization = 0;
  w.unrest = 0;
  logEvent(w, 'regime', 'An uprising replaces the dynasty. Every debt is cancelled', 'critical');
  if (opts.autoConstitution) applyConstitution(w, opts.autoConstitution, false);
  else w.pendingConstitution = true;
}

/** After a revolt, the new order chooses its land rule and, optionally, the Bill of Rights. */
export function applyConstitution(w: World, land: ConstitutionLand, adoptRights: boolean) {
  const idx = indexFields(w);
  if (land === 'return' || land === 'cap') {
    let returned = 0;
    for (const f of w.fields) {
      if (f.ownerHousehold == null && (f.ownerOther === 'A' || f.ownerOther === 'B' || f.ownerOther === 'C')) {
        f.ownerHousehold = f.farmer;
        f.ownerOther = null;
        f.pledgedTo = null;
        returned++;
      }
    }
    if (land === 'cap') {
      const owned = indexFields(w).owned;
      const surplus: number[] = [];
      owned.forEach((list) => {
        if (list.length > 4) surplus.push(...list.slice(4));
      });
      const poorest = [...w.households].sort((a, b) => owned[a.id - 1].length - owned[b.id - 1].length);
      let k = 0;
      for (const fid of surplus) {
        const h = poorest[k++ % Math.max(1, Math.ceil(poorest.length / 3))];
        w.fields[fid].ownerHousehold = h.id;
        w.fields[fid].farmer = h.id;
      }
      logEvent(w, 'reform', `The new order returns ${returned} fields to their farmers and caps holdings at four fields`, 'good');
    } else {
      logEvent(w, 'reform', `The new order returns ${returned} seized fields to the families who farm them`, 'good');
    }
  } else {
    logEvent(w, 'reform', 'The new order keeps holdings as they are', 'info');
  }
  void idx;
  if (adoptRights) setLevers(w, { billOfRights: true }, 'Adopted the 2026 AI Bill of Rights in the new constitution');
  w.pendingConstitution = false;
}

function milestones(w: World, eer: number, lenderShare: number) {
  const m = (key: string, cond: boolean, text: string, severity: TimelineEvent['severity']) => {
    const k = `${key}-${w.dynasty}`;
    if (cond && !w.milestones.includes(k)) {
      w.milestones.push(k);
      logEvent(w, 'milestone', text, severity);
    }
  };
  if (w.season - w.startSeason < 4) return;
  m('eer30', eer >= 0.3, 'Extraction passes 30% of the harvest', 'warn');
  m('eer50', eer >= 0.5, 'Extraction passes 50% of the harvest', 'critical');
  m('lenders-half', lenderShare >= 0.5, 'Lenders now own half the fields', 'critical');
  m('bondage', w.households.filter((h) => h.bondedTo).length >= w.households.length * 0.1, 'One family in ten is in debt bondage', 'critical');
  if (w.levers.granary) {
    const cover = granaryCover(w);
    if (cover >= 1) w.milestones = w.milestones.filter((x) => x !== `granary-low-${w.dynasty}`);
    m('granary-low', cover < 1 && w.season % 4 === 3, 'The granary falls below one season', 'warn');
  }
}

const families = (n: number) => (n === 1 ? 'One family' : `${n} families`);

function endOfYearSummary(w: World) {
  const y = w.yearStats;
  if (y.funeralLoans >= 15) logEvent(w, 'shock', `${y.funeralLoans} families borrow to pay for funerals`, 'info');
  if (y.familiesLostLand >= 10) logEvent(w, 'milestone', `${y.familiesLostLand} families lose land to lenders this year`, 'warn');
  if (y.childrenSold > 0) logEvent(w, 'rights', `${families(y.childrenSold)} ${y.childrenSold === 1 ? 'sells' : 'sell'} a child into service to survive`, 'critical');
  if (y.newBondage >= 5) logEvent(w, 'rights', `${y.newBondage} families are taken into debt bondage`, 'critical');
}

/** Advance the world by one season. */
export function stepSeason(w: World, opts: StepOptions = {}) {
  if (w.ended || w.pendingConstitution) return;
  const sn = w.season % 4;
  if (sn === 0) beginYear(w);
  const idx = indexFields(w);
  harvestIncome(w);
  if (sn === HARVEST_SEASON) {
    disasterRelief(w);
    payDebts(w);
  }
  meetNeeds(w, idx);
  accrueInterest(w);
  if (sn === HARVEST_SEASON) {
    foreclose(w, idx);
    afterHarvest(w, idx);
  }
  runGranary(w);
  if (w.endowment) w.endowment.cash = Math.max(0, w.endowment.cash);
  const eer = extractionRate(w);
  const lenderShare = landShares(w).lenders;
  updateGrievance(w, lenderShare);
  updateState(w, eer, lenderShare);
  updateUnrest(w, opts);
  milestones(w, eer, lenderShare);
  if (sn === 3) {
    endOfYearSummary(w);
    w.history.push(snapshot(w));
    pruneTallies(w);
  }
  w.season++;
  if (w.season >= w.startSeason + w.years * 4) {
    w.ended = true;
    logEvent(w, 'milestone', `The run ends after ${w.years} years`, 'info');
  }
}

export function stepSeasons(w: World, n: number, opts: StepOptions = {}) {
  for (let i = 0; i < n && !w.ended && !w.pendingConstitution; i++) stepSeason(w, opts);
}

// ---------------------------------------------------------------- rule changes

const LEVER_LABELS: Record<keyof Levers, string> = {
  stateLoanAgency: 'State loan agency',
  interestCapAnnual: 'Interest cap',
  stopAtPrincipal: 'Interest stops at principal',
  granary: 'Public granary',
  famineRelief: 'Famine relief',
  collateralProtections: 'Collateral protections',
  endowment: 'Temple endowment',
  billOfRights: 'The 2026 AI Bill of Rights (rights 1 to 6)',
  statusPricing: 'Status-based pricing (historical playback)',
};

export function leverLabel(key: keyof Levers): string {
  return LEVER_LABELS[key];
}

/**
 * Change the rules. Right 1 is built in: only a person can change a rule, and every change is logged.
 * Advisors can read the world but have no way to call this.
 */
export function setLevers(w: World, changes: Partial<Levers>, description?: string, actor: 'person' = 'person') {
  if (actor !== 'person') throw new Error('Only a person can change the rules (right 1)');
  const parts: string[] = [];
  for (const [k, v] of Object.entries(changes) as [keyof Levers, Levers[keyof Levers]][]) {
    if (w.levers[k] === v) continue;
    (w.levers as unknown as Record<string, unknown>)[k] = v;
    const on = v !== false && v !== null;
    parts.push(`${LEVER_LABELS[k]} ${on ? (typeof v === 'number' ? `set to ${k === 'interestCapAnnual' ? `${Math.round(v * 100)}% a year` : `${v}× principal`}` : 'on') : 'off'}`);
    if (k === 'endowment' && v && !w.endowment) {
      w.endowment = {
        principal: w.params.endowmentPrincipal,
        cash: w.params.endowmentPrincipal,
        pool: 0,
        rateAnnual: w.params.endowmentRateAnnual,
        mealsFunded: 0,
        schoolSeasonsFunded: 0,
        foundedSeason: w.season,
      };
    }
    if ((k === 'collateralProtections' || k === 'billOfRights') && v) {
      const freed = w.households.filter((h) => h.bondedTo);
      for (const h of freed) h.bondedTo = null;
      if (freed.length) parts.push(`${freed.length} bonded families freed`);
    }
    if (k === 'billOfRights' && v) {
      for (const t of w.tallies) {
        if (!isOpen(t)) continue;
        t.costLimitMultiple = Math.min(t.costLimitMultiple ?? 1, 1);
        t.inheritance = 'never';
        if (!t.reliefRights.includes('Payments pause when a harvest fails')) t.reliefRights.push('Payments pause when a harvest fails');
      }
    }
    if (k === 'stopAtPrincipal' && typeof v === 'number') {
      for (const t of w.tallies) if (isOpen(t)) t.costLimitMultiple = v;
    }
  }
  if (parts.length === 0) return;
  const text = description ?? parts.join('; ');
  w.ruleChanges.push({ season: w.season, actor, description: text });
  logEvent(w, 'reform', text, 'good');
  if (changes.stateLoanAgency || changes.granary || changes.famineRelief || changes.collateralProtections || changes.billOfRights) {
    w.state.mandate = Math.min(100, w.state.mandate + 3);
  }
}

export type AmnestyScope = 'all' | 'pastPrincipal' | 'poorest';

/** Declare a debt amnesty. Returns how many tallies were cancelled. */
export function declareAmnesty(w: World, scope: AmnestyScope, returnFields: boolean, actor: 'person' = 'person'): number {
  if (actor !== 'person') throw new Error('Only a person can change the rules (right 1)');
  let n = 0;
  const helped = new Set<number>();
  for (const t of w.tallies) {
    if (!isOpen(t) || !PRIVATE.includes(t.lender as 'A')) continue;
    const h = w.households[t.borrower - 1];
    const qualifies =
      scope === 'all' || (scope === 'pastPrincipal' && t.interestCharged >= t.principal) || (scope === 'poorest' && h.poorestFifth);
    if (!qualifies) continue;
    const l = w.lenders.find((x) => x.key === t.lender)!;
    l.writtenOff += balance(t);
    t.principalOutstanding = 0;
    t.interestOutstanding = 0;
    closeTally(w, t, 'forgiven', 'Cancelled by amnesty');
    helped.add(h.id);
    n++;
  }
  let fields = 0;
  if (returnFields) {
    for (const f of w.fields) {
      const inScope = scope === 'all' || helped.has(f.farmer);
      if (f.ownerHousehold == null && f.lostSeason != null && inScope && w.season - f.lostSeason <= 120 && (f.ownerOther === 'A' || f.ownerOther === 'B' || f.ownerOther === 'C')) {
        f.ownerHousehold = f.farmer;
        f.ownerOther = null;
        f.pledgedTo = null;
        f.lostSeason = null;
        fields++;
        helped.add(f.farmer);
      }
    }
  }
  for (const id of helped) {
    const h = w.households[id - 1];
    if (h.bondedTo) h.bondedTo = null;
    h.grievance = Math.max(0, h.grievance - 0.15);
  }
  w.amnestyPremiumUntil = w.season + 40;
  w.state.mandate = Math.min(100, w.state.mandate + 8);
  const scopeText = scope === 'all' ? 'all private debts' : scope === 'pastPrincipal' ? 'loans whose interest has passed the principal' : 'the poorest fifth’s debts';
  const text = `Debt amnesty cancels ${n} tallies (${scopeText})${returnFields ? ` and returns ${fields} seized fields` : ''}`;
  w.ruleChanges.push({ season: w.season, actor, description: text });
  logEvent(w, 'reform', text, 'good');
  return n;
}

export function currentYearStats(w: World): YearStats {
  return w.yearStats;
}

export function floated(w: World) {
  return boatsFloated(w);
}
