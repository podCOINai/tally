// Rights 1 to 6 of the 2026 AI Bill of Rights, as checks in the rules engine.
// Each right has a requirement TallyJibe enforces when the Bill of Rights is switched on,
// and a tripwire that reports whether the run is breaking it.
import { isOpen } from './metrics';
import type { World } from './types';

export type TripStatus = 'holding' | 'watch' | 'fired';

export interface RightCheck {
  n: number;
  title: string;
  right: string;
  requirement: string;
  tripwire: string;
  lesson: string;
  status: TripStatus;
  now: string;
}

export const LATER_RIGHTS: { n: number; title: string }[] = [
  { n: 7, title: 'The other half of the tally' },
  { n: 8, title: 'Know and say no' },
  { n: 9, title: 'Open books on extraction' },
  { n: 10, title: 'Markets without monopolies' },
  { n: 11, title: 'Share the gains' },
  { n: 12, title: 'Peaceful renewal' },
];

function recent<T extends { season: number }>(w: World, list: T[], seasons: number): T[] {
  return list.filter((x) => w.season - x.season < seasons);
}

export function checkRights(w: World): RightCheck[] {
  const out: RightCheck[] = [];
  const on = w.levers.billOfRights;

  out.push({
    n: 1,
    title: 'Human judgment',
    right: 'No AI system may, on its own, deny credit, raise a rate, start collections, seize collateral or report a default.',
    requirement: 'Only a person can press Adopt. Advisors can read the simulation but have no way to change it.',
    tripwire: 'Any rule change with no person behind it.',
    lesson: 'Chinese statecraft kept lenders under accountable officials, not the lender’s ledger.',
    status: 'holding',
    now:
      w.ruleChanges.length === 0
        ? 'No rule changes yet. Every change must be adopted by a person.'
        : `${w.ruleChanges.length} rule change${w.ruleChanges.length > 1 ? 's' : ''}, every one adopted by a person.`,
  });

  const seizures = w.rightsLog.protectedSeizures;
  const yearSeizures = recent(w, seizures, 4);
  const fiveYearSeizures = recent(w, seizures, 20);
  const items = new Map<string, number>();
  const LABEL: Record<string, string> = {
    tools: 'tools seized',
    'family labor': 'families taken into bondage',
    'a child sold into service': 'children sold into service',
  };
  for (const s of yearSeizures) items.set(LABEL[s.item] ?? s.item, (items.get(LABEL[s.item] ?? s.item) ?? 0) + 1);
  out.push({
    n: 2,
    title: 'Keep the means of survival',
    right: 'No one may take, or price access to, a household’s home, the land it farms, the tools of its trade or what it needs to live.',
    requirement: on
      ? 'Enforced: lenders may not take tools, homes, children or labor, and a family’s last field can’t be seized.'
      : 'When the Bill of Rights is on, lenders may not take tools, homes, children or labor, or a family’s last field.',
    tripwire: 'Any seizure of a protected item.',
    lesson: 'Every cycle of revolt in the source began with families losing their fields and houses.',
    status: yearSeizures.length > 0 ? 'fired' : fiveYearSeizures.length > 0 ? 'watch' : 'holding',
    now:
      yearSeizures.length > 0
        ? `This year: ${[...items].map(([k, v]) => `${k} (${v})`).join(', ')}.`
        : fiveYearSeizures.length > 0
          ? `${fiveYearSeizures.length} in the past five years, none this year.`
          : 'None.',
  });

  const stats = [...w.recentYearStats.slice(-3), w.yearStats];
  const marked = stats.reduce((s, y) => s + y.statusMarkedLoans, 0);
  const req = { east: 0, west: 0 };
  const ref = { east: 0, west: 0 };
  for (const y of stats) {
    req.east += y.requests.east;
    req.west += y.requests.west;
    ref.east += y.refusals.east;
    ref.west += y.refusals.west;
  }
  const appr = (q: 'east' | 'west') => (req[q] > 0 ? 1 - ref[q] / req[q] : 1);
  const ratio = Math.min(appr('east'), appr('west')) / Math.max(0.001, Math.max(appr('east'), appr('west')));
  const enough = req.east >= 20 && req.west >= 20;
  out.push({
    n: 3,
    title: 'A fair price, the same for everyone',
    right: 'Rates and terms may not vary by group or by proxies such as postcode. Systems must pass disparity tests.',
    requirement: on
      ? 'Enforced: status-based pricing is blocked. A disparity test runs every season.'
      : 'A disparity test runs every season. Status-based pricing is allowed only in labeled historical playback.',
    tripwire: 'A group’s approval rate below 80% of the highest group’s, or a rate gap by group.',
    lesson: 'Later Indian law codes set interest by caste, from 24% a year for the highest to 60% for the lowest.',
    status: marked > 0 ? 'fired' : enough && ratio < 0.8 ? 'watch' : 'holding',
    now:
      marked > 0
        ? `${marked} loans priced higher for the west quarter in the past four years (historical playback).`
        : `Approval rate: east ${Math.round(appr('east') * 100)}%, west ${Math.round(appr('west') * 100)}%.`,
  });

  let past = 0;
  let near = 0;
  for (const t of w.tallies) {
    if (!isOpen(t)) continue;
    if (t.interestCharged > t.principal + 0.05) past++;
    else if (t.interestCharged > 0.8 * t.principal) near++;
  }
  out.push({
    n: 4,
    title: 'A limit on what any debt can cost',
    right: 'Interest and fees stop once they equal the original principal, and interest never compounds past that point.',
    requirement: on
      ? 'Enforced: interest stops at the principal on every tally.'
      : w.levers.stopAtPrincipal != null
        ? `Interest stops at ${w.levers.stopAtPrincipal}× the principal (lever on).`
        : 'Interest stops at the principal when the Bill of Rights or the lever is on.',
    tripwire: 'Any loan whose interest and fees exceed the principal.',
    lesson: 'Chinese governments cancelled loans whose interest had passed the principal.',
    status: past > 0 ? 'fired' : near > 0 ? 'watch' : 'holding',
    now: past > 0 ? `${past} open loans have charged more interest than they lent.` : near > 0 ? `${near} loans are close to the limit.` : 'None over the limit.',
  });

  const misses = recent(w, w.rightsLog.reliefMisses, 8);
  out.push({
    n: 5,
    title: 'Relief in a disaster',
    right: 'After a disaster, death, serious illness or job loss, payments pause automatically with no added interest.',
    requirement:
      on || w.levers.famineRelief
        ? 'Payments pause automatically when a harvest fails, and grain goes to the hungriest families.'
        : 'Switch on famine relief or the Bill of Rights to pause payments automatically when a harvest fails.',
    tripwire: 'A failed harvest with no automatic payment pause.',
    lesson: 'Wang Mang’s agency lent for funerals interest-free; later dynasties added famine relief.',
    status: misses.length > 0 ? 'fired' : w.disasterThisYear && !(on || w.levers.famineRelief) ? 'watch' : 'holding',
    now: misses.length > 0 ? `A failed harvest hit ${misses[misses.length - 1].households} indebted or hungry families with no pause.` : 'No failed harvest without relief in the past two years.',
  });

  const bonded = w.households.filter((h) => h.bondedTo).length;
  const breaches = recent(w, w.rightsLog.freshStartBreaches, 4);
  const breaches5 = recent(w, w.rightsLog.freshStartBreaches, 20);
  const heirs = breaches.filter((b) => b.what === 'Debt passed to heirs').length;
  out.push({
    n: 6,
    title: 'A fresh start',
    right: 'Debts never pass to children or relatives, no one is held in debt bondage, and unpaid debts expire after a set time.',
    requirement: on
      ? 'Enforced: debts die with the borrower, expire after ten years, and bondage is banned.'
      : 'When the Bill of Rights is on, debts die with the borrower, expire after ten years, and bondage is banned.',
    tripwire: 'Any family in bondage, any debt collected from heirs, or any debt collected after it expires.',
    lesson: 'Indian codes freed debtors in the third generation; Chinese governments banned selling children.',
    status: bonded > 0 || breaches.length > 0 ? 'fired' : breaches5.length > 0 ? 'watch' : 'holding',
    now:
      bonded > 0 || breaches.length > 0
        ? `${bonded} families in bondage; ${heirs} debts passed to heirs this year.`
        : 'No bondage and no inherited debts this year.',
  });

  return out;
}

export function rightsSummary(checks: RightCheck[]) {
  return {
    holding: checks.filter((c) => c.status === 'holding').length,
    watch: checks.filter((c) => c.status === 'watch').length,
    fired: checks.filter((c) => c.status === 'fired').length,
  };
}
