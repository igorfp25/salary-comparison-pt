// Input limits shared by the editor and the import validator, so every value the UI accepts can
// also be exported and imported again. Monetary maxima are far above realistic compensation; they
// exist to keep calculations finite, not to judge plausibility.

import { getIrsTable } from "../data/irs-pt-brackets.js";

/**
 * @typedef {{ min: number, max: number, integer?: boolean }} NumericLimit
 */

const MAX_MONETARY_AMOUNT = 1_000_000_000;

/**
 * Limits for top-level numeric proposal fields. `rnhLimit` is a fraction (0.2 = 20%).
 * `irsDependents` is the widest range; each withholding table may narrow it, see getProposalLimits.
 */
export const PROPOSAL_LIMITS = Object.freeze({
  baseSalary: { min: 0, max: MAX_MONETARY_AMOUNT },
  salaryMonths: { min: 1, max: 14, integer: true },
  mealAllowanceDaily: { min: 0, max: MAX_MONETARY_AMOUNT },
  mealAllowanceMonths: { min: 0, max: 12, integer: true },
  rnhLimit: { min: 0, max: 1 },
  irsDependents: { min: 0, max: 20, integer: true },
});

/** Limits for numeric additional-income fields. `amount` is a value or a percentage, depending on the mode. */
export const INCOME_ITEM_LIMITS = Object.freeze({
  amount: { min: 0, max: MAX_MONETARY_AMOUNT },
  familyMembers: { min: 1, max: 20, integer: true },
  payments: { min: 1, max: 24, integer: true },
});

/** Limits for numeric deduction fields. `amount` is a value or a percentage, depending on the mode. */
export const DEDUCTION_ITEM_LIMITS = Object.freeze({
  amount: { min: 0, max: MAX_MONETARY_AMOUNT },
  dependentAmount: { min: 0, max: MAX_MONETARY_AMOUNT },
  dependents: { min: 0, max: 20, integer: true },
  payments: { min: 1, max: 24, integer: true },
});

const LIMITS_BY_KIND = Object.freeze({
  proposal: PROPOSAL_LIMITS,
  income: INCOME_ITEM_LIMITS,
  deduction: DEDUCTION_ITEM_LIMITS,
});

/**
 * Returns the number of dependants a withholding table accepts: the shared range, narrowed for
 * tables defined "com um ou mais dependentes" (at least one) or "sem dependentes" (none).
 *
 * @param {{ minDependents?: number, maxDependents?: number }} table - A withholding table.
 * @returns {NumericLimit} The accepted range of dependants.
 */
export function getIrsDependentsLimit(table) {
  const { min, max, integer } = PROPOSAL_LIMITS.irsDependents;
  return {
    min: Math.max(min, table.minDependents ?? min),
    max: Math.min(max, table.maxDependents ?? max),
    integer,
  };
}

/**
 * Returns the limits of every numeric field of a proposal, given its other settings: the shared
 * limits, with the number of dependants narrowed to what the proposal's withholding table accepts.
 *
 * @param {{ irsTableId?: string }} proposal - The proposal, or at least its withholding table.
 * @returns {Record<string, NumericLimit>} Limits keyed by field name.
 */
export function getProposalLimits(proposal) {
  return { ...PROPOSAL_LIMITS, irsDependents: getIrsDependentsLimit(getIrsTable(proposal.irsTableId)) };
}

/**
 * Returns the limit for a numeric field of a proposal, income item or deduction item.
 *
 * @param {"proposal" | "income" | "deduction"} kind - Which model the field belongs to.
 * @param {string} field - The field name.
 * @param {object} [proposal] - The proposal being edited. Proposal fields whose limit depends on
 *   its other settings, such as the dependants of its withholding table, use the shared limit
 *   without it.
 * @returns {NumericLimit | undefined} The limit, or undefined when the field is not numeric.
 */
export function getFieldLimit(kind, field, proposal) {
  const limits = kind === "proposal" && proposal ? getProposalLimits(proposal) : LIMITS_BY_KIND[kind];
  return Object.hasOwn(limits ?? {}, field) ? limits[field] : undefined;
}

/**
 * Checks whether a value is a finite number that satisfies a limit.
 *
 * @param {unknown} value - The candidate value.
 * @param {NumericLimit} limit - The limit to satisfy.
 * @returns {boolean} True when the value is acceptable as-is.
 */
export function isWithinLimit(value, limit) {
  return typeof value === "number"
    && Number.isFinite(value)
    && value >= limit.min
    && value <= limit.max
    && (!limit.integer || Number.isInteger(value));
}

/**
 * Coerces any value into the nearest acceptable number for a limit.
 *
 * Non-numeric input (for example an empty field while the user is typing) falls back to the
 * minimum, so calculations never see NaN, negative counts or a zero divisor.
 *
 * @param {unknown} value - The raw value, typically from a form control.
 * @param {NumericLimit} limit - The limit to enforce.
 * @returns {number} A finite number within the limit.
 */
export function clampToLimit(value, limit) {
  const parsed = typeof value === "string" && value.trim() === "" ? Number.NaN : Number(value);
  if (!Number.isFinite(parsed)) return limit.min;
  const bounded = Math.min(Math.max(parsed, limit.min), limit.max);
  return limit.integer ? Math.round(bounded) : bounded;
}
