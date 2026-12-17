import type { RngState } from './rng';

export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: SeasonName[] = ['spring', 'summer', 'autumn', 'winter'];
export const HARVEST_SEASON = 2; // autumn

/** Tunable model parameters. Figures from the source are starting values, not settled facts. */
export interface Params {
  households: number;
  /** Bushels of grain one field yields in a normal year. */
  fieldYield: number;
  /** Bushels one person eats in a season. */
  needPerMemberSeason: number;
  /** Bushels one person earns in a season from crafts and hired work. */
  laborPerMemberSeason: number;
  /** Share of the harvest paid as land tax (Han land tax was one-thirtieth). */
  taxShare: number;
  /** Share of the harvest a tenant pays the landowner. */
  rentShare: number;
  /** Bushels a proper funeral costs. */
  funeralCost: number;
  /** Private lenders' starting monthly rate. */
  lenderBaseRateMonthly: number;
  /** Extra monthly rate charged to the riskiest borrowers. */
  lenderRiskPremiumMonthly: number;
  /** Extra monthly rate a lender charges when it dominates local credit. */
  lenderMarketPowerMonthly: number;
  /** Price per field in a distress sale. */
  distressLandPrice: number;
  /** Bushels of debt each pledged field secures. */
  bushelsPerPledgedField: number;
  /** Yearly odds of a drought or flood. */
  disasterChance: number;
  /** Yearly odds of an epidemic. */
  epidemicChance: number;
  /** Yearly odds of a frontier raid. */
  raidChance: number;
  /** Extraction a household tolerates before grievance rises. */
  grievanceTolerance: number;
  /** Grain the wider state sends the county each season. */
  stateAllocationPerSeason: number;
  /** What officials, soldiers and upkeep cost each season. */
  adminCostPerSeason: number;
  /** Harvests a loan may go unpaid before the lender forecloses. */
  harvestsBeforeForeclosure: number;
  /** Whether uprisings can happen. Off while a scenario's back-story is generated. */
  revoltsEnabled: boolean;
  /** Whether a harsh regime lets lenders take labor (bondage) and sell children. */
  harshCollateral: boolean;
  /** Bushels donated to found a temple endowment. */
  endowmentPrincipal: number;
  /** Yearly rate the endowment lends at. */
  endowmentRateAnnual: number;
  /** Bushels the state lending agency can lend from the treasury. */
  agencyCapital: number;
}

/** The policy levers a person can adopt. Only a person can change them. */
export interface Levers {
  /** Wang Mang's agency: interest-free emergency loans for one season (90 days), then 10% a year. */
  stateLoanAgency: boolean;
  /** Yearly interest ceiling, or null for none. */
  interestCapAnnual: number | null;
  /** Interest stops once it equals this multiple of the principal, or null for never. */
  stopAtPrincipal: number | null;
  /** Public granary: stores grain in good years and lends it cheaply in bad ones. */
  granary: boolean;
  /** Famine relief: pauses payments and hands out grain when a harvest fails. */
  famineRelief: boolean;
  /** Collateral protections: lenders may never seize tools, homes or children, or take labor. */
  collateralProtections: boolean;
  /** A temple endowment that lends at a fixed rate forever and spends only the interest. */
  endowment: boolean;
  /** Enforce rights 1 to 6 of the 2026 AI Bill of Rights in the rules engine. */
  billOfRights: boolean;
  /** Historical playback only: lenders charge the west quarter more. Off by default. */
  statusPricing: boolean;
}

export type LenderKey = 'A' | 'B' | 'C' | 'temple' | 'agency' | 'granary';

export interface Field {
  id: number;
  /** Household id (1-based) when a family owns it; otherwise null. */
  ownerHousehold: number | null;
  /** Private lender, temple or state when a family does not own it. */
  ownerOther: 'A' | 'B' | 'C' | 'temple' | 'state' | null;
  /** The household that works the field. */
  farmer: number;
  /** Tally id this field is pledged to, if any. */
  pledgedTo: string | null;
  /** Season the field was seized or sold, if it was. */
  lostSeason: number | null;
}

export interface Household {
  id: number;
  name: string;
  quarter: 'east' | 'west';
  members: number;
  headAge: number;
  grain: number;
  tools: boolean;
  home: boolean;
  /** Lender key when the family is in debt bondage. */
  bondedTo: LenderKey | null;
  grievance: number;
  /** Wellbeing measured at each harvest, 0 to 1. */
  wellbeing: number;
  /** Wellbeing at the run's first harvest, or null before it. */
  wellbeing0: number | null;
  poorestFifth: boolean;
  hungrySeasons: number;
  hungryThisYear: number;
  /** Rolling four-season accounts for the extraction rate. */
  produced: number[];
  extracted: number[];
  /** Season until which lenders refuse this family. */
  refusedUntil: number;
  /** Relief pause: no payments or interest before this season. */
  pausedUntil: number;
  /** Pending one-off cost such as a funeral, in bushels. */
  pendingCost: number;
  pendingPurpose: string | null;
  lostFieldSeason: number | null;
  /** Fields at the start of the run, for land-share wellbeing. */
  fields0: number;
}

export interface Lender {
  key: 'A' | 'B' | 'C';
  name: string;
  capital: number;
  interestEarned: number;
  rentEarned: number;
  writtenOff: number;
}

export interface Receipt {
  season: number;
  amount: number;
  note: string;
}

export type TallyStatus =
  | 'active'
  | 'overdue'
  | 'paused'
  | 'repaid'
  | 'forgiven'
  | 'seized'
  | 'written-off'
  | 'expired';

export interface Tally {
  id: string;
  borrower: number;
  lender: LenderKey;
  purpose: string;
  issued: number;
  unit: 'bu';
  principal: number;
  rateMonthly: number;
  compound: boolean;
  /** Months of grace with no interest (the agency's 90 days). */
  graceSeasons: number;
  costLimitMultiple: number | null;
  collateral: string[];
  pledgedFields: number[];
  reliefRights: string[];
  inheritance: 'heirs' | 'never';
  aiDisclosure: string;
  interestCharged: number;
  principalOutstanding: number;
  interestOutstanding: number;
  paid: number;
  overdueHarvests: number;
  pausedUntil: number;
  status: TallyStatus;
  receipts: Receipt[];
  closedSeason: number | null;
  lastFitCheck: number | null;
  /** If the lender's half was altered: which field and the altered value. */
  lenderAlteration: { field: 'principal' | 'rateMonthly'; value: number } | null;
}

export interface StateAgent {
  treasury: number;
  granary: number;
  mandate: number;
  capacity: number;
  capture: number;
  agencyLent: number;
  reliefSpent: number;
  reliefSpentYear: number;
}

export interface Endowment {
  principal: number;
  cash: number;
  pool: number;
  rateAnnual: number;
  mealsFunded: number;
  schoolSeasonsFunded: number;
  foundedSeason: number;
}

export type EventKind =
  | 'shock'
  | 'reform'
  | 'revolt'
  | 'regime'
  | 'milestone'
  | 'story'
  | 'rights';

export interface TimelineEvent {
  season: number;
  kind: EventKind;
  text: string;
  severity: 'info' | 'warn' | 'critical' | 'good';
}

export interface RuleChange {
  season: number;
  actor: 'person';
  description: string;
}

export interface RightsLog {
  /** Seasons in which a protected item was seized, with what it was. */
  protectedSeizures: { season: number; item: string; household: number }[];
  /** Seasons in which a debt passed to heirs or was collected after expiry. */
  freshStartBreaches: { season: number; what: string; household: number }[];
  /** Disasters without an automatic payment pause. */
  reliefMisses: { season: number; households: number }[];
}

export interface YearSnapshot {
  year: number;
  eer: number;
  bfi: number;
  bfiPoorest: number;
  householdLandShare: number;
  tenancy: number;
  bondage: number;
  unrest: number;
  uprisingOdds: number;
  mandate: number;
  granaryCover: number;
  treasury: number;
  gini: number;
  debtToOutput: number;
}

export type ConstitutionLand = 'keep' | 'return' | 'cap';

/** Counters for one year, shown in banners and used by the rights checks. */
export interface YearStats {
  year: number;
  funeralLoans: number;
  familiesLostLand: number;
  fieldsLost: number;
  newBondage: number;
  childrenSold: number;
  hungryFamilies: number;
  reliefCost: number;
  requests: { east: number; west: number };
  refusals: { east: number; west: number };
  statusMarkedLoans: number;
  loansIssued: number;
}

export interface World {
  version: 1;
  scenarioId: string;
  scenarioName: string;
  seed: string;
  season: number;
  /** Season the visible run starts at (after any back-story). */
  startSeason: number;
  years: number;
  params: Params;
  levers: Levers;
  rng: RngState;
  households: Household[];
  fields: Field[];
  lenders: Lender[];
  state: StateAgent;
  endowment: Endowment | null;
  tallies: Tally[];
  nextTallyNum: number;
  events: TimelineEvent[];
  history: YearSnapshot[];
  ruleChanges: RuleChange[];
  rightsLog: RightsLog;
  harvestFactor: number;
  disasterThisYear: boolean;
  epidemicThisYear: boolean;
  organization: number;
  unrest: number;
  uprisingOdds: number;
  dynasty: number;
  revolts: number;
  regimeChanges: number;
  amnestyPremiumUntil: number;
  /** Set when a revolt succeeds and the new order must choose its rules. */
  pendingConstitution: boolean;
  /** Milestones already announced, so each appears once. */
  milestones: string[];
  /** First-harvest baseline for the extraction rate. */
  eerStart: number | null;
  yearStats: YearStats;
  lastYearStats: YearStats | null;
  /** The last few years' stats, newest last, for rights checks. */
  recentYearStats: YearStats[];
  ended: boolean;
}
