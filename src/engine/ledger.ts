// The Tally ledger: every loan has two matching halves. Neither side can change the terms alone.
import { sha256Hex } from './sha256';
import type { Tally, World } from './types';

type Side = 'borrower' | 'lender';

function halfContent(t: Tally, side: Side) {
  const terms = {
    id: t.id,
    borrower: t.borrower,
    lender: t.lender,
    purpose: t.purpose,
    issued: t.issued,
    unit: t.unit,
    principal: t.principal,
    rateMonthly: t.rateMonthly,
    compound: t.compound,
    graceSeasons: t.graceSeasons,
    costLimitMultiple: t.costLimitMultiple,
    collateral: t.collateral,
    reliefRights: t.reliefRights,
    inheritance: t.inheritance,
    aiDisclosure: t.aiDisclosure,
  };
  if (side === 'lender' && t.lenderAlteration) {
    (terms as Record<string, unknown>)[t.lenderAlteration.field] = t.lenderAlteration.value;
  }
  return { terms, receipts: t.receipts.map((r) => [r.season, r.amount, r.note]) };
}

export function fingerprint(t: Tally, side: Side): string {
  return sha256Hex(JSON.stringify(halfContent(t, side)));
}

export function shortPrint(hex: string): string {
  return `${hex.slice(0, 4)} ${hex.slice(4, 8)} … ${hex.slice(-8, -4)} ${hex.slice(-4)}`;
}

export interface FitResult {
  match: boolean;
  borrowerPrint: string;
  lenderPrint: string;
  differences: { field: string; borrower: string; lender: string }[];
}

/** Compare the two halves. A mismatch means someone altered a record, and shows where. */
export function checkFit(w: World, t: Tally): FitResult {
  const b = fingerprint(t, 'borrower');
  const l = fingerprint(t, 'lender');
  t.lastFitCheck = w.season;
  const differences: FitResult['differences'] = [];
  if (t.lenderAlteration) {
    const f = t.lenderAlteration.field;
    const label = f === 'principal' ? 'Principal' : 'Monthly rate';
    const fmt = (v: number) => (f === 'principal' ? `${v} bu` : `${(v * 100).toFixed(1)}%`);
    differences.push({ field: label, borrower: fmt(t[f]), lender: fmt(t.lenderAlteration.value) });
  }
  return { match: b === l, borrowerPrint: b, lenderPrint: l, differences };
}

export function balanceOf(t: Tally): number {
  return t.principalOutstanding + t.interestOutstanding;
}

/** What the borrower would owe today if rights 4 (cost limit) had applied from the start. */
export function owedUnderRights(t: Tally): { owed: number; interestLimit: number } {
  const interestLimit = t.principal;
  const charged = Math.min(t.interestCharged, interestLimit);
  const owed = Math.max(0, t.principal + charged - t.paid);
  return { owed, interestLimit };
}

export function lenderName(key: Tally['lender']): string {
  switch (key) {
    case 'temple':
      return 'Temple endowment';
    case 'agency':
      return 'State loan agency';
    case 'granary':
      return 'Public granary';
    default:
      return `Lender ${key}`;
  }
}

export function statusLabel(t: Tally): string {
  if (t.lenderAlteration && (t.status === 'active' || t.status === 'overdue' || t.status === 'paused')) return 'Halves don’t match';
  switch (t.status) {
    case 'active':
      return 'Active';
    case 'overdue':
      return 'Overdue';
    case 'paused':
      return 'Paused: relief';
    case 'repaid':
      return 'Repaid · closed';
    case 'forgiven':
      return 'Forgiven · closed';
    case 'seized':
      return 'Field seized · closed';
    case 'written-off':
      return 'Written off · closed';
    case 'expired':
      return 'Expired · closed';
  }
}
