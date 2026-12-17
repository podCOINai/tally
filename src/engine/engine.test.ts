import { describe, expect, it } from 'vitest';
import {
  boatsFloated,
  checkFit,
  checkRights,
  choose,
  createWorld,
  declareAmnesty,
  extractionRate,
  forecast,
  generateProposals,
  headline,
  isOpen,
  landShares,
  sceneFor,
  setLevers,
  startStory,
  stepSeasons,
} from './index';
import { sha256Hex } from './sha256';

describe('sha256', () => {
  it('matches the standard test vectors', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });
});

describe('the simulation', () => {
  it('is deterministic: the same seed and choices give the same run', () => {
    const a = createWorld('dynastic-cycle', 'same');
    const b = createWorld('dynastic-cycle', 'same');
    stepSeasons(a, 120, { autoConstitution: 'return' });
    stepSeasons(b, 120, { autoConstitution: 'return' });
    expect(headline(a)).toEqual(headline(b));
    expect(a.tallies.map((t) => t.id)).toEqual(b.tallies.map((t) => t.id));
  });

  it('starts a new dynasty with extraction near the source’s 3%', () => {
    const w = createWorld('dynastic-cycle', 'fair');
    stepSeasons(w, 4);
    expect(extractionRate(w)).toBeGreaterThan(0.02);
    expect(extractionRate(w)).toBeLessThan(0.07);
    expect(landShares(w).households).toBeGreaterThan(0.95);
  });

  it('concentrates land and raises extraction when nothing restrains lenders', () => {
    const w = createWorld('dynastic-cycle', 'unrestrained', { params: { revoltsEnabled: false } });
    stepSeasons(w, 4);
    const eer0 = extractionRate(w);
    stepSeasons(w, 4 * 120);
    expect(landShares(w).lenders).toBeGreaterThan(0.2);
    expect(extractionRate(w)).toBeGreaterThan(eer0 + 0.1);
  });

  it('starts the Western Han crisis with lenders holding much of the land', () => {
    const w = createWorld('western-han', 'han');
    expect(extractionRate(w)).toBeGreaterThan(0.22);
    expect(landShares(w).lenders).toBeGreaterThan(0.4);
    expect(w.events.length).toBeGreaterThan(0);
  });

  it('can end a dynasty in revolt, cancelling debts', () => {
    let revolted = false;
    for (const seed of ['r1', 'r2', 'r3', 'r4']) {
      const w = createWorld('western-han', seed, { years: 60 });
      stepSeasons(w, 4 * 60, { autoConstitution: 'return' });
      if (w.regimeChanges > 0) {
        revolted = true;
        expect(w.events.some((e) => e.kind === 'regime')).toBe(true);
      }
    }
    expect(revolted).toBe(true);
  });

  it('measures Boats Floated against the first harvest', () => {
    const w = createWorld('dynastic-cycle', 'bfi');
    expect(boatsFloated(w).all).toBe(1);
    stepSeasons(w, 3);
    expect(w.households.every((h) => h.wellbeing0 != null)).toBe(true);
    expect(w.households.filter((h) => h.poorestFifth).length).toBe(48);
  });
});

describe('levers and rights', () => {
  it('right 1: only a person can change the rules', () => {
    const w = createWorld('dynastic-cycle', 'r1');
    expect(() => setLevers(w, { granary: true }, undefined, 'advisor' as 'person')).toThrow();
    setLevers(w, { granary: true });
    expect(w.ruleChanges).toHaveLength(1);
    expect(w.ruleChanges[0].actor).toBe('person');
  });

  it('stops interest at the principal when the lever is on', () => {
    const w = createWorld('western-han', 'cap');
    setLevers(w, { stopAtPrincipal: 1 });
    stepSeasons(w, 4 * 20, { autoConstitution: 'return' });
    const over = w.tallies.filter((t) => isOpen(t) && t.issued >= w.startSeason && t.interestCharged > t.principal + 0.01);
    expect(over).toHaveLength(0);
  });

  it('keeps new private loans under an interest cap', () => {
    const w = createWorld('dynastic-cycle', 'cap15');
    setLevers(w, { interestCapAnnual: 0.15 });
    stepSeasons(w, 4 * 30, { autoConstitution: 'return' });
    const fresh = w.tallies.filter((t) => ['A', 'B', 'C'].includes(t.lender));
    expect(fresh.length).toBeGreaterThan(0);
    expect(fresh.every((t) => t.rateMonthly <= 0.15 / 12 + 1e-9)).toBe(true);
  });

  it('under the Bill of Rights: no bondage, no protected seizures, no inherited debts', () => {
    const w = createWorld('western-han', 'rights');
    setLevers(w, { billOfRights: true });
    const enacted = w.season;
    stepSeasons(w, 4 * 25, { autoConstitution: 'return' });
    expect(w.households.filter((h) => h.bondedTo)).toHaveLength(0);
    expect(w.rightsLog.protectedSeizures.filter((s) => s.season >= enacted)).toHaveLength(0);
    expect(w.rightsLog.freshStartBreaches.filter((s) => s.season >= enacted)).toHaveLength(0);
    const checks = checkRights(w);
    expect(checks.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(checks[3].status).not.toBe('fired');
  });

  it('a debt amnesty cancels loans whose interest has passed the principal', () => {
    const w = createWorld('western-han', 'amnesty');
    const before = w.tallies.filter((t) => isOpen(t) && ['A', 'B', 'C'].includes(t.lender) && t.interestCharged >= t.principal).length;
    expect(before).toBeGreaterThan(0);
    const n = declareAmnesty(w, 'pastPrincipal', true);
    expect(n).toBe(before);
    expect(w.tallies.filter((t) => isOpen(t) && ['A', 'B', 'C'].includes(t.lender) && t.interestCharged >= t.principal)).toHaveLength(0);
  });

  it('a reform package lowers extraction and heads off revolt in the Western Han crisis', () => {
    let revoltsNone = 0;
    let revoltsReform = 0;
    for (const seed of ['p1', 'p2', 'p3']) {
      const a = createWorld('western-han', seed, { years: 20 });
      stepSeasons(a, 80, { autoConstitution: 'keep' });
      revoltsNone += a.regimeChanges;
      const b = createWorld('western-han', seed, { years: 20 });
      const start = extractionRate(b);
      setLevers(b, { stateLoanAgency: true, granary: true, famineRelief: true, endowment: true });
      declareAmnesty(b, 'pastPrincipal', true);
      stepSeasons(b, 80, { autoConstitution: 'keep' });
      revoltsReform += b.regimeChanges;
      expect(extractionRate(b)).toBeLessThan(start);
    }
    expect(revoltsReform).toBeLessThanOrEqual(revoltsNone);
  });
});

describe('the Tally ledger', () => {
  it('halves match until someone alters one, and the fit check shows where', () => {
    const w = createWorld('western-han', 'ledger');
    const t = w.tallies.find((x) => isOpen(x) && !x.lenderAlteration)!;
    expect(checkFit(w, t).match).toBe(true);
    t.lenderAlteration = { field: 'principal', value: t.principal * 1.25 };
    const fit = checkFit(w, t);
    expect(fit.match).toBe(false);
    expect(fit.differences[0].field).toBe('Principal');
  });
});

describe('advisors and forecasts', () => {
  it('pairs every proposal with an opposing view from another advisor', () => {
    const w = createWorld('western-han', 'council');
    const ps = generateProposals(w);
    expect(ps.length).toBeGreaterThanOrEqual(2);
    for (const p of ps) {
      expect(p.opposing.advisor).not.toBe(p.advisor);
      expect(p.restsOn.length).toBeGreaterThan(0);
      if (p.action.type === 'levers') expect(p.action.changes.statusPricing).toBeUndefined();
    }
  });

  it('forecasts come with ranges and never change the live world', () => {
    const w = createWorld('western-han', 'forecast');
    const season = w.season;
    const f = forecast(w, { type: 'levers', changes: { stateLoanAgency: true } }, { futures: 4, years: 2 });
    expect(w.season).toBe(season);
    expect(w.levers.stateLoanAgency).toBe(false);
    for (const o of [f.baseline, f.proposal]) {
      expect(o.eer.low).toBeLessThanOrEqual(o.eer.median);
      expect(o.eer.median).toBeLessThanOrEqual(o.eer.high);
    }
  });
});

describe('Story mode', () => {
  it('plays through five chapters and compares the council’s choices', () => {
    let s = startStory();
    expect(sceneFor(s).title).toBe('Your father has died');
    expect(sceneFor(s).stats[1].value).toBe('3');
    s = choose(s, 'lender');
    expect(s.chapter).toBe(2);
    expect(s.outcome?.length).toBeGreaterThan(1);
    s = choose(s, 'borrow');
    expect(s.chapter).toBe(3);
    s = choose(s, 'rights');
    expect(s.chapter).toBe(4);
    s = choose(s, 'reflect');
    const end = sceneFor(s);
    expect(end.comparison).toHaveLength(4);
    expect(end.comparison!.filter((r) => r.yours)).toHaveLength(1);
    expect(end.reflection).toHaveLength(3);
  });

  it('gives the same ending for the same choices', () => {
    const run = () => {
      let s = startStory();
      for (const c of ['temple', 'tighten', 'wang']) s = choose(s, c);
      return headline(s.world);
    };
    expect(run()).toEqual(run());
  });
});
