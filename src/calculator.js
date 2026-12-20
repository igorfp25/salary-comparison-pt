import { irsPt } from "./data/irs-pt-brackets.js";
import { getMealTaxFreeDailyLimit } from "./data/meal-allowance-pt.js";
import { rnhPt } from "./data/rnh-pt.js";
import { socialSecurityPt } from "./data/social-security-pt.js";

// The withholding tables are designed around the standard 14 annual salary payments. The rate is
// always looked up with annual taxable income spread over 14 payments, so offers with the same
// annual income get the same rate whether they pay 12 or 14 salaries or spread pay into bonuses.
// The goal is a fair annual comparison, not a payslip-by-payslip simulation.
export const IRS_REFERENCE_PAYMENTS_PER_YEAR = 14;

// Averages are over calendar months so offers with different payment counts can be compared.
const MONTHS_PER_YEAR = 12;

/**
 * Line kinds returned by calculateProposal. The UI translates them, so the calculator stays
 * free of user-facing text.
 */
export const LINE_KINDS = Object.freeze({
  baseSalary: "baseSalary",
  mealAllowanceExempt: "mealAllowanceExempt",
  mealAllowanceTaxable: "mealAllowanceTaxable",
  income: "income",
  deduction: "deduction",
});

/**
 * Rounds monetary values to cents before they are presented or returned as totals.
 *
 * @param {number} value - Amount in euros.
 * @returns {number} The amount rounded to two decimal places.
 */
export function roundCurrency(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Calculates a complete annual compensation breakdown for one proposal.
 *
 * Inputs are defensively coerced to finite, non-negative numbers, so partially edited or
 * malformed proposals still produce finite results instead of NaN or untaxed income.
 *
 * @param {object} input - The proposal to calculate, including its own RNH cap settings.
 * @param {object} [config] - Overrides for the IRS table, Social Security rate and working-day
 *   assumption.
 * @returns {object} Annual totals, the applied IRS rate, the RNH settings that produced it and the
 *   individual calculation lines. Each line has a `kind` (see LINE_KINDS), the user's `label`
 *   (possibly empty) and, for additional income, the income `type`. Income and deduction lines
 *   also carry the `itemId` of the item they come from.
 */
export function calculateProposal(input, config = {}) {
  // Defaults provide a stable calculation baseline while allowing callers to override assumptions.
  const settings = {
    irsTable: irsPt,
    socialSecurityRate: socialSecurityPt.employeeRate,
    workingDaysPerMonth: 22,
    ...config,
  };
  const rnh = rnhSettings(input);
  const salaryMonths = number(input.salaryMonths, 14);
  const baseSalary = number(input.baseSalary);
  const annualBaseSalary = baseSalary * salaryMonths;
  const baseSalaryBasis = { monthly: baseSalary, annual: annualBaseSalary };
  const incomeItems = Array.isArray(input.incomeItems) ? input.incomeItems : [];
  const deductionItems = Array.isArray(input.deductionItems) ? input.deductionItems : [];

  const meal = mealAllowanceSplit(input, settings);
  const incomeAmounts = incomeItems.map((item) => annualIncomeAmount(item, baseSalaryBasis));
  const annualTaxableForIrs = annualBaseSalary
    + meal.annualTaxable
    + incomeItems.reduce((total, item, index) => total + (item.subjectToIrs ? incomeAmounts[index] : 0), 0);
  const monthlyTaxableIncome = annualTaxableForIrs / IRS_REFERENCE_PAYMENTS_PER_YEAR;
  const irsRate = resolveIrsRate(monthlyTaxableIncome, { irsTable: settings.irsTable, ...rnh });
  const ssRate = settings.socialSecurityRate;

  const salaryLine = incomeLine({ kind: LINE_KINDS.baseSalary }, annualBaseSalary, true, true, irsRate, ssRate);
  const mealLines = [
    incomeLine({ kind: LINE_KINDS.mealAllowanceExempt }, meal.annualExempt, false, false, irsRate, ssRate),
    incomeLine({ kind: LINE_KINDS.mealAllowanceTaxable }, meal.annualTaxable, true, true, irsRate, ssRate),
  ];
  const incomeLines = incomeItems.map((item, index) => incomeLine(
    { kind: LINE_KINDS.income, type: item.type, label: item.label ?? "", itemId: item.id },
    incomeAmounts[index],
    Boolean(item.subjectToIrs),
    Boolean(item.subjectToSs),
    irsRate,
    ssRate,
  ));
  const deductionLines = deductionItems.map((item) => deductionLine(
    { kind: LINE_KINDS.deduction, label: item.label ?? "", itemId: item.id },
    annualDeductionAmount(item, annualBaseSalary),
  ));
  const earningLines = [salaryLine, ...mealLines, ...incomeLines];
  const lines = [...earningLines, ...deductionLines];
  const totals = lines.reduce(addLine, emptyTotals());

  return {
    id: input.id,
    name: input.name,
    rnhEnabled: rnh.rnhEnabled,
    rnhLimit: rnh.rnhLimit,
    monthlyTaxableIncome: roundCurrency(monthlyTaxableIncome),
    irsRate,
    annualGross: roundCurrency(earningLines.reduce((total, line) => total + line.annualGross, 0)),
    annualDeductions: roundCurrency(-deductionLines.reduce((total, line) => total + line.annualNet, 0)),
    annualTaxes: roundCurrency(totals.annualTaxes),
    annualSocialSecurity: roundCurrency(totals.annualSocialSecurity),
    annualNet: roundCurrency(totals.annualNet),
    averageMonthlyNet: roundCurrency(totals.annualNet / MONTHS_PER_YEAR),
    lines: lines.map(roundLine),
  };
}

/**
 * Resolves the IRS withholding rate for a monthly taxable amount, applying the RNH cap when enabled.
 *
 * @param {number} monthlyTaxableIncome - Monthly amount subject to IRS.
 * @param {{ irsTable: object, rnhEnabled: boolean, rnhLimit?: number }} settings - Table and cap settings.
 * @returns {number} The rate as a fraction, rounded to four decimal places.
 */
export function resolveIrsRate(monthlyTaxableIncome, settings) {
  // Also rejects NaN, which compares false against every bracket limit.
  if (!(monthlyTaxableIncome > 0)) return 0;

  const bracket = settings.irsTable.brackets.find((item) => monthlyTaxableIncome <= item.upperLimit);
  if (!bracket) return 0;

  // The withholding-table abatement is encoded as factors to preserve its official formula.
  const abatement = bracket.abatements.a * bracket.abatements.b * (bracket.abatements.c - bracket.abatements.d * monthlyTaxableIncome);
  const calculatedRate = roundToFour((bracket.marginalRate * monthlyTaxableIncome - abatement) / monthlyTaxableIncome);

  return settings.rnhEnabled && calculatedRate > settings.rnhLimit
    ? settings.rnhLimit
    : Math.max(calculatedRate, 0);
}

// The RNH cap is a property of each proposal, so offers with and without the regime can be
// compared. Only an explicit `true` enables it; a missing limit falls back to the statutory rate.
function rnhSettings(input) {
  return {
    rnhEnabled: input.rnhEnabled === true,
    rnhLimit: number(input.rnhLimit, rnhPt.irsRateLimit),
  };
}

function incomeLine(identity, annualGross, subjectToIrs, subjectToSs, irsRate, socialSecurityRate) {
  const annualTaxes = subjectToIrs ? -annualGross * irsRate : 0;
  const annualSocialSecurity = subjectToSs ? -annualGross * socialSecurityRate : 0;
  return { ...identity, annualGross, annualTaxes, annualSocialSecurity, annualNet: annualGross + annualTaxes + annualSocialSecurity };
}

// Deductions reduce net income without changing gross income or statutory taxes in this model.
function deductionLine(identity, annualDeduction) {
  return { ...identity, annualGross: 0, annualTaxes: 0, annualSocialSecurity: 0, annualNet: -annualDeduction };
}

// Splits the annual meal allowance at the statutory daily limit for the selected payment method:
// the part above the limit is subject to IRS and Social Security, the rest is exempt.
function mealAllowanceSplit(input, settings) {
  const dailyAllowance = number(input.mealAllowanceDaily);
  const workingDays = settings.workingDaysPerMonth * number(input.mealAllowanceMonths, 11);
  const taxFreeDailyLimit = getMealTaxFreeDailyLimit(input.mealAllowancePaymentMethod);
  return {
    annualExempt: Math.min(dailyAllowance, taxFreeDailyLimit) * workingDays,
    annualTaxable: Math.max(dailyAllowance - taxFreeDailyLimit, 0) * workingDays,
  };
}

// Supports the calculation modes exposed by the additional-income form.
function annualIncomeAmount(item, baseSalary) {
  const payments = number(item.payments, 1);
  if (item.calculationMode === "baseSalaryPercentage") return baseSalary.annual * normalizeRate(item.amount);
  if (item.calculationMode === "monthlyBaseSalaryPercentage") return baseSalary.monthly * normalizeRate(item.amount) * payments;
  if (item.calculationMode === "familyMember") return number(item.amount) * number(item.familyMembers, 1) * payments;
  return number(item.amount) * payments;
}

// Supports the calculation modes exposed by the deduction form.
function annualDeductionAmount(item, annualBaseSalary) {
  const payments = number(item.payments, 1);
  if (item.calculationMode === "baseSalaryPercentage") return annualBaseSalary * normalizeRate(item.amount);
  if (item.calculationMode === "healthInsuranceFamily") {
    return (number(item.amount) + number(item.dependentAmount) * number(item.dependents)) * payments;
  }
  return number(item.amount) * payments;
}

// Builds the accumulator used to combine individual compensation lines.
function emptyTotals() {
  return { annualGross: 0, annualTaxes: 0, annualSocialSecurity: 0, annualNet: 0 };
}

function addLine(total, line) {
  return {
    annualGross: total.annualGross + line.annualGross,
    annualTaxes: total.annualTaxes + line.annualTaxes,
    annualSocialSecurity: total.annualSocialSecurity + line.annualSocialSecurity,
    annualNet: total.annualNet + line.annualNet,
  };
}

function roundLine(line) {
  return {
    ...line,
    annualGross: roundCurrency(line.annualGross),
    annualTaxes: roundCurrency(line.annualTaxes),
    annualSocialSecurity: roundCurrency(line.annualSocialSecurity),
    annualNet: roundCurrency(line.annualNet),
  };
}

// Converts input values safely: non-finite values use the fallback and negative values become zero,
// because every amount, count and percentage in a proposal is non-negative by definition.
function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(parsed, 0) : fallback;
}

function normalizeRate(value) {
  return number(value) / 100;
}

function roundToFour(value) {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}
