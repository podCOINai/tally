// The council. Advisors read the simulation and propose; they never act.
// Every proposal names its basis and comes with an opposing view from another advisor.
import { isOpen, landShares, headline } from './metrics';
import { checkRights } from './rights';
import type { Action } from './forecast';
import type { World } from './types';

export type AdvisorName = 'The Minister' | 'The Village Elder' | 'The Lender';

export const ADVISORS: { name: AdvisorName; speaksFor: string; initials: string }[] = [
  { name: 'The Minister', speaksFor: 'Stability and the mandate', initials: 'Mi' },
  { name: 'The Village Elder', speaksFor: 'Households', initials: 'El' },
  { name: 'The Lender', speaksFor: 'Creditors', initials: 'Le' },
];

export interface Proposal {
  id: string;
  advisor: AdvisorName;
  title: string;
  basis: string;
  why: string;
  action: Action;
  opposing: { advisor: AdvisorName; text: string };
  /** The rule or parameter each claim rests on. */
  restsOn: string;
}

export function generateProposals(w: World): Proposal[] {
  const out: Proposal[] = [];
  const h = headline(w);
  const shares = landShares(w);
  const checks = checkRights(w);
  const lastYear = w.lastYearStats ?? w.yearStats;
  const pastPrincipal = w.tallies.filter((t) => isOpen(t) && t.interestCharged >= t.principal).length;
  const lv = w.levers;

  // The Minister speaks for stability: act before unrest peaks.
  if (!lv.stateLoanAgency) {
    out.push({
      id: 'agency',
      advisor: 'The Minister',
      title: 'Open a state loan agency',
      basis: 'Wang Mang’s reform, 9 AD',
      why: `${lastYear.funeralLoans > 0 ? `${lastYear.funeralLoans === 1 ? 'One family' : `${lastYear.funeralLoans} families`} borrowed for funerals last year, most from private lenders at 4% a month or more.` : 'Families who borrow for funerals and emergencies pay private lenders 4% a month or more.'} The agency lends for funerals and emergencies interest-free for 90 days, then at 10% a year, from a fund of ${w.params.agencyCapital.toLocaleString()} bushels.`,
      action: { type: 'levers', changes: { stateLoanAgency: true } },
      opposing: {
        advisor: 'The Lender',
        text: 'Cheap state loans will undercut private lenders, and the treasury carries every default. Once the fund is lent out, families are back at our door.',
      },
      restsOn: 'Lever: state loan agency. Parameters: agency fund, lender base rate.',
    });
  } else if (!lv.granary || !lv.famineRelief) {
    out.push({
      id: 'granary',
      advisor: 'The Minister',
      title: 'Fill a public granary and pause payments when harvests fail',
      basis: 'Han public granaries and the standard famine relief',
      why: `The granary holds ${h.granaryCover.toFixed(1)} seasons of grain. A granary buys in good years and lends cheaply in bad ones; famine relief pauses every payment when a harvest falls by a third or more.`,
      action: { type: 'levers', changes: { granary: true, famineRelief: true } },
      opposing: {
        advisor: 'The Lender',
        text: 'Grain for the reserve comes out of the treasury and some of it spoils. Paused payments delay what borrowers owe us.',
      },
      restsOn: 'Levers: public granary, famine relief. Parameters: granary target of one season, spoilage.',
    });
  } else if (!lv.endowment) {
    out.push({
      id: 'endowment',
      advisor: 'The Minister',
      title: 'Found a temple endowment',
      basis: 'Buddhist inexhaustible treasuries',
      why: `Donors give ${w.params.endowmentPrincipal.toLocaleString()} bushels that are lent forever at ${Math.round(w.params.endowmentRateAnnual * 100)}% a year. The interest pays for meals in hard seasons and a village school; the principal is never spent.`,
      action: { type: 'levers', changes: { endowment: true } },
      opposing: {
        advisor: 'The Lender',
        text: 'A temple that lends below our rates takes our best borrowers. And it won’t give back a single field.',
      },
      restsOn: 'Lever: temple endowment. Parameters: principal, endowment rate.',
    });
  }

  // The Village Elder speaks for households.
  if (pastPrincipal > 0 && shares.lenders > 0.15) {
    out.push({
      id: 'amnesty-past-principal',
      advisor: 'The Village Elder',
      title: 'Cancel loans whose interest has passed the principal',
      basis: 'later dynasties’ debt relief',
      why: `${pastPrincipal} open loans have already earned more interest than was lent. Cancel them, and return fields seized from those families in the last 30 years.`,
      action: { type: 'amnesty', scope: 'pastPrincipal', returnFields: true },
      opposing: {
        advisor: 'The Lender',
        text: 'After an amnesty, lenders add about a point a month to new loans for ten years, unless a cap or a public lender keeps rates down.',
      },
      restsOn: 'Action: debt amnesty (loans past principal, with seized fields returned). Parameter: amnesty rate premium.',
    });
  } else if (!lv.collateralProtections && !lv.billOfRights && checks[1].status !== 'holding') {
    out.push({
      id: 'protections',
      advisor: 'The Village Elder',
      title: 'Ban seizing tools, homes and children',
      basis: 'laws against selling children',
      why: `${checks[1].now} No lender may take what a family needs to keep farming or keep its children, and families in bondage go free.`,
      action: { type: 'levers', changes: { collateralProtections: true } },
      opposing: {
        advisor: 'The Lender',
        text: 'Without that collateral we turn away families who own no land. Some will go hungry unless public credit fills the gap.',
      },
      restsOn: 'Lever: collateral protections.',
    });
  } else if (lv.stopAtPrincipal == null && !lv.billOfRights) {
    out.push({
      id: 'stop-at-principal',
      advisor: 'The Village Elder',
      title: 'Stop interest once it equals the principal',
      basis: 'Chinese annulment of loans whose interest exceeded the principal',
      why: 'No family should pay more in interest than it borrowed. Interest stops counting at the principal, on old loans and new.',
      action: { type: 'levers', changes: { stopAtPrincipal: 1 } },
      opposing: {
        advisor: 'The Lender',
        text: 'Old loans stop earning, so we have less capital to lend next year.',
      },
      restsOn: 'Lever: interest stops at principal (1×).',
    });
  } else if (!lv.billOfRights) {
    out.push({
      id: 'rights',
      advisor: 'The Village Elder',
      title: 'Adopt rights 1 to 6 of the 2026 AI Bill of Rights',
      basis: 'the 2026 AI Bill of Rights',
      why: 'One package: interest stops at the principal, payments pause after disasters and deaths, debts die with the borrower and expire after ten years, bondage ends, and a family’s last field can’t be taken.',
      action: { type: 'levers', changes: { billOfRights: true } },
      opposing: {
        advisor: 'The Lender',
        text: 'A last field that can’t be seized secures nothing, so one-field and landless families will get less private credit.',
      },
      restsOn: 'Lever: the 2026 AI Bill of Rights, rights 1 to 6.',
    });
  }

  // The Lender makes the strongest case for credit supply, without recommending anything that breaks the Bill of Rights.
  const refusals = lastYear.refusals.east + lastYear.refusals.west;
  if (lv.interestCapAnnual != null && lv.interestCapAnnual < 0.24 && refusals > 10) {
    out.push({
      id: 'raise-cap',
      advisor: 'The Lender',
      title: 'Raise the interest cap to 24% a year',
      basis: 'the cost of caps to credit supply',
      why: `We turned away ${refusals} requests last year because the cap is below what risky loans cost. A higher cap lets us lend to more families instead of watching them sell land.`,
      action: { type: 'levers', changes: { interestCapAnnual: 0.24 } },
      opposing: {
        advisor: 'The Village Elder',
        text: 'Families who do borrow would pay more and lose land sooner. Public credit would reach them without the higher rate.',
      },
      restsOn: 'Lever: interest cap. Rule: lenders refuse risky borrowers when their rate would exceed the cap.',
    });
  } else if (!lv.endowment && !out.some((p) => p.id === 'endowment')) {
    out.push({
      id: 'endowment-lender',
      advisor: 'The Lender',
      title: 'Let the temple lend instead of cancelling contracts',
      basis: 'Buddhist inexhaustible treasuries',
      why: `A temple fund of ${w.params.endowmentPrincipal.toLocaleString()} donated bushels, lent at ${Math.round(w.params.endowmentRateAnnual * 100)}% a year, adds credit without breaking anyone’s contract.`,
      action: { type: 'levers', changes: { endowment: true } },
      opposing: {
        advisor: 'The Village Elder',
        text: 'Cheaper credit helps, but it returns no seized field and stops no foreclosure already under way.',
      },
      restsOn: 'Lever: temple endowment. Parameters: principal, endowment rate.',
    });
  }
  return out;
}
