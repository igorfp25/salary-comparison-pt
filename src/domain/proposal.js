import { getIrsTable, irsPt } from "../data/irs-pt-brackets.js";
import { rnhPt } from "../data/rnh-pt.js";
import { clampToLimit, getIrsDependentsLimit } from "./constraints.js";

// Lists the income types supported by the proposal editor.
export const INCOME_TYPES = [
  "annualBonus",
  "carAllowance",
  "transportAllowance",
  "remoteWorkAllowance",
  "otherPayment",
];

// Lists the possible payment methods for the meal allowance benefit. Different methods may have different tax rules.
export const MEAL_ALLOWANCE_PAYMENT_METHODS = [
  "card",
  "cash",
];

// Provides domain defaults whenever the user creates or changes an income type.
const INCOME_DEFAULTS = {
  annualBonus: { calculationMode: "baseSalaryPercentage", payments: 1, subjectToIrs: true, subjectToSs: true },
  carAllowance: { calculationMode: "fixed", payments: 12, subjectToIrs: true, subjectToSs: false },
  transportAllowance: { calculationMode: "fixed", payments: 12, subjectToIrs: false, subjectToSs: false },
  remoteWorkAllowance: { calculationMode: "fixed", payments: 12, subjectToIrs: true, subjectToSs: true },
  otherPayment: { calculationMode: "fixed", payments: 1, subjectToIrs: true, subjectToSs: true },
};

/**
 * Creates an empty proposal with the standard Portuguese defaults (14 salary and 11 meal payments),
 * the default IRS withholding table without dependants and the RNH cap turned off.
 *
 * @param {string} [name] - Display name; callers supply localised text.
 * @returns {object} A new proposal with a fresh UUID.
 */
export function createProposal(name = "") {
  // IDs are generated locally so proposals can be selected and cloned without persistence.
  return {
    id: crypto.randomUUID(),
    name,
    baseSalary: 0,
    salaryMonths: 14,
    mealAllowanceDaily: 0,
    mealAllowanceMonths: 11,
    mealAllowancePaymentMethod: MEAL_ALLOWANCE_PAYMENT_METHODS[0],
    // The household situation belongs to each proposal so different tax profiles can be compared.
    ...irsProfileForTable(irsPt.defaultTableId, 0),
    // The RNH cap belongs to each proposal so offers with and without the regime can be compared.
    // RNH is closed to new entrants, so most users should not have the cap applied by default.
    rnhEnabled: false,
    rnhLimit: rnhPt.irsRateLimit,
    incomeItems: [],
    deductionItems: [],
  };
}

/**
 * Resolves the IRS profile of a proposal that uses a withholding table. The number of dependants is
 * kept when the table accepts it and otherwise becomes the nearest count it does accept, so moving
 * to a table defined with one or more dependants, or without any, never leaves an impossible pair.
 *
 * @param {string} tableId - The withholding table; unknown identifiers resolve to the default table.
 * @param {unknown} dependents - The proposal's current number of dependants.
 * @returns {{ irsTableId: string, irsDependents: number }} The table and a count it accepts.
 */
export function irsProfileForTable(tableId, dependents) {
  const table = getIrsTable(tableId);
  return {
    irsTableId: table.id,
    irsDependents: clampToLimit(dependents, getIrsDependentsLimit(table)),
  };
}

/**
 * Creates an additional-income item with the defaults for its type.
 *
 * @param {string} [type] - One of INCOME_TYPES; unknown types use the "otherPayment" defaults.
 * @returns {object} A new income item with a fresh UUID.
 */
export function createIncomeItem(type = "otherPayment") {
  const defaults = INCOME_DEFAULTS[type] ?? INCOME_DEFAULTS.otherPayment;
  return {
    id: crypto.randomUUID(),
    type,
    label: "",
    amount: 0,
    familyMembers: 1,
    ...defaults,
  };
}

/**
 * Creates a fixed monthly deduction item.
 *
 * @returns {object} A new deduction item with a fresh UUID.
 */
export function createDeductionItem() {
  return {
    id: crypto.randomUUID(),
    label: "",
    calculationMode: "fixed",
    amount: 0,
    payments: 12,
    dependentAmount: 0,
    dependents: 0,
  };
}

/**
 * Copies a proposal under a new name, giving the copy and all of its items new IDs.
 *
 * @param {object} proposal - The proposal to copy.
 * @param {string} name - Display name for the copy.
 * @returns {object} The independent copy.
 */
export function cloneProposal(proposal, name) {
  // Nested items receive new IDs to avoid collisions with the source proposal in the UI.
  return {
    ...proposal,
    id: crypto.randomUUID(),
    name,
    incomeItems: proposal.incomeItems.map((item) => ({ ...item, id: crypto.randomUUID() })),
    deductionItems: proposal.deductionItems.map((item) => ({ ...item, id: crypto.randomUUID() })),
  };
}
