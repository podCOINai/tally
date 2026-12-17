// Story mode: a guided scenario for one class period. You are Household 57.
// Every outcome comes from the same engine as Sandbox; the story only sets the scene.
import { createWorld } from './scenarios';
import { applyAction, type Action } from './forecast';
import { makeLoan, sellField, setLevers, stepSeasons } from './sim';
import { boatsFloated, extractionRate, householdDebt, indexFields, isOpen, landShares } from './metrics';
import { lenderName } from './ledger';
import type { World } from './types';

export const STORY_HOUSEHOLD = 57;
export const STORY_CHAPTERS = 5;

export interface StoryChoice {
  id: string;
  label: string;
  detail: string;
}

export interface StoryStat {
  label: string;
  value: string;
}

export interface StoryScene {
  chapter: number;
  when: string;
  title: string;
  role: string;
  body: string[];
  stats: StoryStat[];
  choices: StoryChoice[];
  reflection?: string[];
  comparison?: { label: string; eer: string; lenders: string; floated: string; revolt: string; family: string; yours: boolean }[];
}

export interface StoryState {
  world: World;
  chapter: number;
  picks: string[];
  /** What happened after the last choice, shown before the next chapter. */
  outcome: string[] | null;
  /** A copy of the world at the council, for the ending's comparison. */
  councilWorld: World | null;
}

function household(w: World) {
  return w.households[STORY_HOUSEHOLD - 1];
}

function familyStats(w: World): StoryStat[] {
  const h = household(w);
  const idx = indexFields(w);
  const owned = idx.owned[h.id - 1].length;
  const farmed = idx.farmed[h.id - 1].length;
  const debt = householdDebt(w, h.id);
  return [
    { label: 'Grain', value: `${Math.round(h.grain)} bu` },
    { label: 'Fields', value: owned === farmed ? `${owned}` : `${owned} own · ${farmed - owned} rented` },
    { label: 'Debts', value: debt > 0.5 ? `${Math.round(debt)} bu` : 'None' },
  ];
}

function yearOf(w: World) {
  return Math.floor((w.season - w.startSeason) / 4) + 1;
}

/** Start a new story. The same choices always lead to the same ending. */
export function startStory(seed = 'split-tally'): StoryState {
  const w = createWorld('story', seed, { years: 40 });
  // Four quiet years pass before the story begins.
  stepSeasons(w, 16, { autoConstitution: 'return' });
  resetFamily(w);
  // Donors have just endowed the village temple, so it has grain to lend.
  setLevers(w, { endowment: true }, 'Donors endow the village temple');
  return { world: w, chapter: 1, picks: [], outcome: null, councilWorld: null };
}

/** Household 57 begins Chapter 1 with three fields, five people, no debts and six bushels after a flood. */
function resetFamily(w: World) {
  const h = household(w);
  for (const t of w.tallies) {
    if (t.borrower === h.id && isOpen(t)) {
      t.principalOutstanding = 0;
      t.interestOutstanding = 0;
      t.status = 'repaid';
      t.closedSeason = w.season;
    }
  }
  const mine = w.fields.filter((f) => f.farmer === h.id || f.ownerHousehold === h.id);
  for (const f of mine) {
    f.ownerHousehold = h.id;
    f.ownerOther = null;
    f.farmer = h.id;
    f.pledgedTo = null;
  }
  // Exactly three fields: take from or give to the neighbours.
  let owned = w.fields.filter((f) => f.ownerHousehold === h.id);
  for (const f of owned.slice(3)) {
    f.ownerHousehold = 58;
    f.farmer = 58;
  }
  owned = w.fields.filter((f) => f.ownerHousehold === h.id);
  for (let k = owned.length; k < 3; k++) {
    const f = w.fields.find((x) => x.ownerHousehold != null && x.ownerHousehold !== h.id && w.fields.filter((y) => y.ownerHousehold === x.ownerHousehold).length > 3);
    if (!f) break;
    f.ownerHousehold = h.id;
    f.farmer = h.id;
  }
  h.members = 5;
  h.headAge = 34;
  h.grain = 6;
  h.tools = true;
  h.bondedTo = null;
  h.pendingCost = 0;
  h.pendingPurpose = null;
  h.grievance = 0.1;
}

/** Force a failed harvest in the coming year (the story's drought). */
function stepWithDrought(w: World, seasons: number) {
  const saved = w.params.disasterChance;
  w.params.disasterChance = 1;
  w.disasterThisYear = false;
  stepSeasons(w, 1, { autoConstitution: 'return' });
  w.params.disasterChance = saved;
  stepSeasons(w, seasons - 1, { autoConstitution: 'return' });
}

const bushels = (n: number) => `${n} bushel${n === 1 ? '' : 's'}`;

const CLOSED: Record<string, string> = {
  repaid: 'repaid in full',
  forgiven: 'forgiven',
  seized: 'closed when the lender seized your land',
  'written-off': 'written off by the lender',
  expired: 'expired under the ten-year rule',
};

function describeLoans(w: World): string[] {
  const h = household(w);
  const lines: string[] = [];
  let small = 0;
  let smallOpen = 0;
  for (const t of w.tallies) {
    if (t.borrower !== h.id || t.issued < w.startSeason + 16) continue;
    if (t.purpose !== 'Funeral' && t.purpose !== 'Drought') {
      small++;
      if (isOpen(t)) smallOpen++;
      continue;
    }
    const charged = Math.round(t.interestCharged);
    const paid = Math.round(t.paid);
    const owe = Math.round(t.principalOutstanding + t.interestOutstanding);
    const what = `Your ${t.purpose.toLowerCase()} tally with ${lenderName(t.lender)}`;
    if (isOpen(t)) {
      lines.push(`${what} has charged ${bushels(charged)} of interest on ${t.principal} borrowed. You’ve paid ${paid} and still owe ${bushels(owe)}.`);
    } else {
      lines.push(`${what} is ${CLOSED[t.status] ?? t.status}. It charged ${bushels(charged)} of interest on ${t.principal} borrowed.`);
    }
  }
  if (small > 0) {
    lines.push(`You also borrowed food ${small === 1 ? 'once' : `${small} times`} in lean seasons${smallOpen ? `; ${smallOpen} of those loans ${smallOpen === 1 ? 'is' : 'are'} still open` : ', and repaid it all'}.`);
  }
  return lines;
}

function lostFieldsLine(w: World, before: number): string | null {
  const now = indexFields(w).owned[STORY_HOUSEHOLD - 1].length;
  if (now < before) return `Your family lost ${before - now} field${before - now > 1 ? 's' : ''} to the lender. You still farm ${before - now > 1 ? 'them' : 'it'}, but now you pay half of each harvest as rent.`;
  if (now > before) return `Your family regained ${now - before} field${now - before > 1 ? 's' : ''}.`;
  return null;
}

export function sceneFor(s: StoryState): StoryScene {
  const w = s.world;
  const year = yearOf(w);
  const season = ['spring', 'summer', 'autumn', 'winter'][w.season % 4];
  const when = `Chapter ${s.chapter} of ${STORY_CHAPTERS} · Year ${year}, ${season}`;
  const role = 'You: farmer, Household 57';
  if (s.chapter === 1) {
    return {
      chapter: 1,
      when,
      role,
      title: 'Your father has died',
      body: [
        'A proper funeral costs 20 bushels of grain. After the flood you have 6, and the harvest is five months away.',
        'Lender A will lend at 5% a month, compounding, with two of your fields as security. The temple lends at a fixed 15% a year, if it still has grain to lend.',
      ],
      stats: familyStats(w),
      choices: [
        { id: 'lender', label: 'Borrow 20 bushels from the lender', detail: '5% a month, two fields as collateral' },
        { id: 'temple', label: 'Ask the temple for help', detail: 'Monasteries lend at a fixed rate' },
        { id: 'small', label: 'Hold a small funeral, borrow nothing', detail: 'Keep your fields, but the village will talk' },
      ],
    };
  }
  if (s.chapter === 2) {
    return {
      chapter: 2,
      when,
      role,
      title: 'The drought',
      body: ['Last year’s harvest came in a third short. The granary in the county town is empty, and the lender’s rates have not fallen.'],
      stats: familyStats(w),
      choices: [
        { id: 'sell', label: 'Sell a field to the lender', detail: 'Grain now; you farm it as a tenant after' },
        { id: 'borrow', label: 'Borrow 15 bushels more', detail: '5% a month, compounding' },
        { id: 'tighten', label: 'Eat less and wait for the harvest', detail: 'No new debt, but the children go hungry' },
      ],
    };
  }
  if (s.chapter === 3) {
    const shares = landShares(w);
    return {
      chapter: 3,
      when,
      role: 'You: farmer, Household 57, invited to the council',
      title: 'A seat at the council',
      body: [
        `Lenders now own ${Math.round(shares.lenders * 100)}% of the fields, and ${Math.round(extractionRate(w) * 100)}% of each harvest goes to tax, rent and interest. The magistrate asks one farmer to help choose the county’s answer.`,
        'Each advisor has a plan. Whatever you pick runs for the next 20 years, and an uprising can still happen.',
      ],
      stats: familyStats(w),
      choices: [
        { id: 'wang', label: 'The Minister: Wang Mang’s package', detail: 'State loan agency, public granary, famine relief' },
        { id: 'amnesty', label: 'The Village Elder: cancel and cap', detail: 'Cancel loans past principal, return seized fields, interest stops at principal' },
        { id: 'rights', label: 'Adopt the 2026 AI Bill of Rights', detail: 'Rights 1 to 6: limits on cost, relief, a fresh start, the last field protected' },
        { id: 'none', label: 'The Lender: leave the market alone', detail: 'No new rules' },
      ],
    };
  }
  if (s.chapter === 4) {
    const h = household(w);
    const idx = indexFields(w);
    const owned = idx.owned[h.id - 1].length;
    const floated = boatsFloated(w);
    const shares = landShares(w);
    const body: string[] = [];
    body.push(
      owned >= 3
        ? 'Your grandchildren farm the same three fields your father did.'
        : owned > 0
          ? `Your family owns ${owned} field${owned > 1 ? 's' : ''} and rents the rest from a lender.`
          : h.bondedTo
            ? `Your family is in bondage to ${lenderName(h.bondedTo)}.`
            : 'Your family owns no land. It farms as tenants and hires out on the estates.',
    );
    body.push(
      `Across the county, lenders own ${Math.round(shares.lenders * 100)}% of the fields, extraction is ${Math.round(extractionRate(w) * 100)}%, and ${Math.round(floated.all * 100)}% of families are at least as well off as when the story began.${w.regimeChanges > 0 ? ' An uprising overthrew the dynasty along the way.' : ''}`,
    );
    return {
      chapter: 4,
      when,
      role,
      title: 'Twenty years on',
      body,
      stats: familyStats(w),
      choices: [{ id: 'reflect', label: 'Compare the other choices', detail: 'Same village, same weather, different rules' }],
    };
  }
  return {
    chapter: 5,
    when,
    role,
    title: 'What would the other choices have done?',
    body: ['Each plan ran from the same council, with the same weather, for the same 20 years.'],
    stats: familyStats(w),
    choices: [{ id: 'restart', label: 'Play again', detail: 'Make different choices' }],
    comparison: s.councilWorld ? compareCouncil(s) : [],
    reflection: [
      'Which rule changed who owned your family’s fields by the end?',
      'Who paid for the relief, and was it worth it?',
      'Which right in the 2026 AI Bill of Rights would have protected your family first, and why?',
    ],
  };
}

const COUNCIL_ACTIONS: Record<string, { label: string; actions: Action[] }> = {
  wang: { label: 'Wang Mang’s package', actions: [{ type: 'levers', changes: { stateLoanAgency: true, granary: true, famineRelief: true } }] },
  amnesty: {
    label: 'Cancel and cap',
    actions: [
      { type: 'amnesty', scope: 'pastPrincipal', returnFields: true },
      { type: 'levers', changes: { stopAtPrincipal: 1 } },
    ],
  },
  rights: { label: 'The AI Bill of Rights', actions: [{ type: 'levers', changes: { billOfRights: true } }] },
  none: { label: 'Leave the market alone', actions: [] },
};

function compareCouncil(s: StoryState) {
  const rows = [];
  for (const [id, plan] of Object.entries(COUNCIL_ACTIONS)) {
    const w = structuredClone(s.councilWorld!);
    for (const a of plan.actions) applyAction(w, a);
    stepSeasons(w, 80, { autoConstitution: 'return' });
    const owned = indexFields(w).owned[STORY_HOUSEHOLD - 1].length;
    rows.push({
      label: plan.label,
      eer: `${Math.round(extractionRate(w) * 100)}%`,
      lenders: `${Math.round(landShares(w).lenders * 100)}%`,
      floated: `${Math.round(boatsFloated(w).all * 100)}%`,
      revolt: w.regimeChanges > s.councilWorld!.regimeChanges ? 'Yes' : 'No',
      family: `${owned} field${owned === 1 ? '' : 's'}`,
      yours: s.picks[2] === id,
    });
  }
  return rows;
}

/** Apply the player's choice and advance to the next chapter. */
export function choose(s: StoryState, choice: string): StoryState {
  if (choice === 'restart') return startStory();
  const w = s.world;
  const h = household(w);
  const before = indexFields(w).owned[h.id - 1].length;
  const outcome: string[] = [];
  const next: StoryState = { ...s, picks: [...s.picks, choice] };
  if (s.chapter === 1) {
    if (choice === 'lender') {
      makeLoan(w, h, 'A', 20, 0.05, true, 'Funeral', 2);
      h.grain -= 20;
      outcome.push('Lender A breaks a tally in two. Your half records 20 bushels at 5% a month, with two fields pledged. The funeral is a proper one.');
    } else if (choice === 'temple') {
      if (w.endowment && w.endowment.cash >= 20) {
        makeLoan(w, h, 'temple', 20, w.endowment.rateAnnual / 12, false, 'Funeral', 0);
        h.grain -= 20;
        outcome.push('The monks lend you 20 bushels at 15% a year. Their interest feeds the hungry in bad seasons. No field is pledged.');
      } else {
        makeLoan(w, h, 'A', 20, 0.05, true, 'Funeral', 2);
        h.grain -= 20;
        outcome.push('The temple has lent out its grain. You go to Lender A after all: 20 bushels at 5% a month, two fields pledged.');
      }
    } else {
      h.grievance = Math.min(1, h.grievance + 0.15);
      h.grain -= 4;
      outcome.push('You bury your father simply. Neighbors whisper, but you owe nobody.');
    }
    stepWithDrought(w, 8);
    stepWithDrought(w, 4);
    outcome.push('The flood spoils this year’s harvest too. Three years pass, and in Year 7 a drought cuts the harvest again.');
    outcome.push(...describeLoans(w));
    const lost = lostFieldsLine(w, before);
    if (lost) outcome.push(lost);
    next.chapter = 2;
  } else if (s.chapter === 2) {
    if (choice === 'sell') {
      const got = sellField(w, h);
      outcome.push(got > 0 ? `You sell a field for ${Math.round(got)} bushels. You keep farming it, but half of each harvest from it now goes to the lender.` : 'No one will buy: every field you own is already pledged.');
    } else if (choice === 'borrow') {
      makeLoan(w, h, 'A', 15, 0.05, true, 'Drought', 1);
      outcome.push('Lender A lends 15 bushels more at 5% a month.');
    } else {
      h.grievance = Math.min(1, h.grievance + 0.1);
      outcome.push('You stretch the grain. The children are thin by summer.');
    }
    stepSeasons(w, 16, { autoConstitution: 'return' });
    outcome.push('Four more years pass.');
    outcome.push(...describeLoans(w));
    const lost = lostFieldsLine(w, before);
    if (lost) outcome.push(lost);
    next.chapter = 3;
  } else if (s.chapter === 3) {
    next.councilWorld = structuredClone(w);
    const plan = COUNCIL_ACTIONS[choice] ?? COUNCIL_ACTIONS.none;
    for (const a of plan.actions) applyAction(w, a, a.type === 'levers' ? `The council adopts ${plan.label.toLowerCase()}` : undefined);
    const revoltsBefore = w.regimeChanges;
    stepSeasons(w, 80, { autoConstitution: 'return' });
    outcome.push(`The council adopts ${plan.label.toLowerCase()}. Twenty years pass.`);
    if (w.regimeChanges > revoltsBefore) outcome.push('Unrest boiled over: an uprising replaced the dynasty, cancelled every debt and returned seized fields to their farmers.');
    const lost = lostFieldsLine(w, before);
    if (lost) outcome.push(lost);
    next.chapter = 4;
  } else if (s.chapter === 4) {
    next.chapter = 5;
  }
  next.outcome = outcome.length ? outcome : null;
  return next;
}
