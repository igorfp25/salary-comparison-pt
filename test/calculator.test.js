import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateProposal,
  IRS_REFERENCE_PAYMENTS_PER_YEAR,
  LINE_KINDS,
  resolveIrsRate,
  roundCurrency,
} from "../src/calculator.js";
import { irsPt } from "../src/data/irs-pt-brackets.js";

const noTaxTable = { brackets: [] };
const fixedTaxTable = {
  brackets: [{
    upperLimit: Number.POSITIVE_INFINITY,
    marginalRate: 0.2,
    abatements: { a: 1, b: 1, c: 0, d: 0 },
  }],
};
const realTable = { irsTable: irsPt };
// Isolates gross amounts from taxes so calculation modes can be checked directly.
const grossOnly = { irsTable: noTaxTable, socialSecurityRate: 0 };

function proposal(overrides = {}) {
  return {
    id: "offer",
    name: "Offer",
    baseSalary: 0,
    salaryMonths: 14,
    mealAllowanceDaily: 0,
    mealAllowanceMonths: 11,
    mealAllowancePaymentMethod: "card",
    incomeItems: [],
    deductionItems: [],
    ...overrides,
  };
}

function lineAmount(result, label) {
  return result.lines.find((line) => line.label === label)?.annualGross;
}

test("calculator returns a zero tax rate without taxable income or a matching bracket", () => {
  assert.equal(resolveIrsRate(0, { irsTable: fixedTaxTable, rnhEnabled: false }), 0);
  assert.equal(resolveIrsRate(Number.NaN, { irsTable: fixedTaxTable, rnhEnabled: false }), 0);
  assert.equal(resolveIrsRate(1000, { irsTable: noTaxTable, rnhEnabled: false }), 0);
});

test("calculator applies income, meal allowance, deductions and statutory contributions", () => {
  const result = calculateProposal({
    id: "offer-1",
    name: "Offer 1",
    baseSalary: 3000,
    salaryMonths: 12,
    mealAllowanceDaily: 15,
    mealAllowanceMonths: 11,
    mealAllowancePaymentMethod: "card",
    incomeItems: [
      {
        type: "annualBonus",
        calculationMode: "baseSalaryPercentage",
        amount: 10,
        payments: 1,
        subjectToIrs: true,
        subjectToSs: true,
      },
      {
        type: "carAllowance",
        calculationMode: "fixed",
        amount: 100,
        payments: 12,
        subjectToIrs: false,
        subjectToSs: false,
      },
    ],
    deductionItems: [{ label: "Insurance", calculationMode: "fixed", amount: 50, payments: 12 }],
  }, {
    irsTable: fixedTaxTable,
    socialSecurityRate: 0.1,
    workingDaysPerMonth: 20,
  });

  assert.equal(result.annualGross, 44100);
  assert.equal(result.irsRate, 0.2);
  assert.equal(result.annualTaxes, -8119.76);
  assert.equal(result.annualSocialSecurity, -4059.88);
  assert.equal(result.annualDeductions, 600);
  assert.equal(result.annualNet, 31320.36);
  assert.equal(result.averageMonthlyNet, 2610.03);
});

test("calculator caps IRS withholding when the RNH limit is enabled", () => {
  assert.equal(resolveIrsRate(3000, { irsTable: fixedTaxTable, rnhEnabled: true, rnhLimit: 0.15 }), 0.15);
});

test("currency rounding handles floating point values", () => {
  assert.equal(roundCurrency(1.005), 1.01);
});

// Expected rates are computed by hand from the published formula
// (R x marginal rate - abatement) / R, so a transcription error in the table fails here.
test("the 2026 IRS table produces the expected withholding rates", () => {
  const expectedRates = [
    [991, 0],
    [1000, 0.0041], // 12.5% x R - 12.5% x 2.6 x (1372.15 - R)
    [1500, 0.0628],
    [3000, 0.1334],
    [10000, 0.2793],
    [30000, 0.3777],
    [200_000_000, 0.4717],
  ];

  for (const [monthlyIncome, rate] of expectedRates) {
    assert.equal(resolveIrsRate(monthlyIncome, realTable), rate, `monthly income ${monthlyIncome}`);
  }
});

test("the 2026 IRS table is continuous at every bracket boundary", () => {
  for (const { upperLimit } of irsPt.brackets.filter((bracket) => Number.isFinite(bracket.upperLimit))) {
    const below = resolveIrsRate(upperLimit, realTable);
    const above = resolveIrsRate(upperLimit + 0.01, realTable);
    assert.ok(Math.abs(above - below) <= 0.0002, `jump at ${upperLimit}: ${below} -> ${above}`);
  }
});

test("the RNH cap limits rates from the real table only when it is lower", () => {
  assert.equal(resolveIrsRate(10000, { irsTable: irsPt, rnhEnabled: true, rnhLimit: 0.2 }), 0.2);
  assert.equal(resolveIrsRate(3000, { irsTable: irsPt, rnhEnabled: true, rnhLimit: 0.2 }), 0.1334);
});

test("calculateProposal uses the 2026 table by default", () => {
  const result = calculateProposal(proposal({ baseSalary: 3000 }));

  assert.equal(result.irsRate, 0.1334);
  assert.equal(result.annualGross, 42000);
  assert.equal(result.annualTaxes, -5602.8);
  assert.equal(result.annualSocialSecurity, -4620);
  assert.equal(result.annualNet, 31777.2);
});

test("every income and deduction calculation mode resolves the expected annual amount", () => {
  const result = calculateProposal(proposal({
    baseSalary: 2000,
    incomeItems: [
      { label: "Annual %", calculationMode: "baseSalaryPercentage", amount: 5, payments: 1, subjectToIrs: true },
      { label: "Monthly %", calculationMode: "monthlyBaseSalaryPercentage", amount: 10, payments: 12, subjectToIrs: true },
      { label: "Per member", calculationMode: "familyMember", amount: 50, familyMembers: 3, payments: 12 },
      { label: "Fixed", calculationMode: "fixed", amount: 100, payments: 12 },
    ],
    deductionItems: [
      { label: "Deduction %", calculationMode: "baseSalaryPercentage", amount: 1, payments: 12 },
      { label: "Family insurance", calculationMode: "healthInsuranceFamily", amount: 30, dependentAmount: 20, dependents: 2, payments: 12 },
      { label: "Fixed deduction", calculationMode: "fixed", amount: 10, payments: 12 },
    ],
  }), grossOnly);

  assert.equal(lineAmount(result, "Annual %"), 1400);
  assert.equal(lineAmount(result, "Monthly %"), 2400);
  assert.equal(lineAmount(result, "Per member"), 1800);
  assert.equal(lineAmount(result, "Fixed"), 1200);
  assert.deepEqual(
    ["Deduction %", "Family insurance", "Fixed deduction"].map((label) => result.lines.find((line) => line.label === label).annualNet),
    [-280, -840, -120],
  );
  assert.equal(result.annualGross, 28000 + 1400 + 2400 + 1800 + 1200);
  assert.equal(result.annualDeductions, 1240);
  assert.equal(result.annualNet, 34800 - 1240);
});

test("meal allowance is split by the exemption limit of the selected payment method", () => {
  const meal = { mealAllowanceDaily: 12, mealAllowanceMonths: 11 };
  const card = calculateProposal(proposal({ ...meal, mealAllowancePaymentMethod: "card" }), grossOnly);
  const cash = calculateProposal(proposal({ ...meal, mealAllowancePaymentMethod: "cash" }), grossOnly);
  const unknown = calculateProposal(proposal({ ...meal, mealAllowancePaymentMethod: "voucher" }), grossOnly);

  // 22 working days x 11 payments = 242 days.
  assert.deepEqual([card.lines[1].annualGross, card.lines[2].annualGross], [2531.32, 372.68]);
  assert.deepEqual([cash.lines[1].annualGross, cash.lines[2].annualGross], [1488.3, 1415.7]);
  assert.deepEqual(unknown.lines.slice(1, 3), card.lines.slice(1, 3));
});

test("the taxable meal allowance is subject to IRS and Social Security, the exempt part is not", () => {
  const result = calculateProposal(
    proposal({ mealAllowanceDaily: 12, mealAllowancePaymentMethod: "cash" }),
    { irsTable: fixedTaxTable, socialSecurityRate: 0.11 },
  );
  const [, exempt, taxable] = result.lines;

  assert.equal(exempt.annualTaxes + exempt.annualSocialSecurity, 0);
  assert.equal(taxable.annualTaxes, roundCurrency(-1415.7 * 0.2));
  assert.equal(taxable.annualSocialSecurity, roundCurrency(-1415.7 * 0.11));
});

test("zero or empty salary payments do not leave other taxable income untaxed", () => {
  const bonus = [{ calculationMode: "fixed", amount: 50000, payments: 1, subjectToIrs: true, subjectToSs: true }];

  for (const salaryMonths of [0, ""]) {
    const result = calculateProposal(proposal({ baseSalary: 3000, salaryMonths, incomeItems: bonus }), realTable);
    assert.equal(
      result.irsRate,
      resolveIrsRate(50000 / IRS_REFERENCE_PAYMENTS_PER_YEAR, realTable),
      `salaryMonths ${JSON.stringify(salaryMonths)}`,
    );
    assert.ok(result.irsRate > 0);
    assert.ok(result.annualTaxes < 0);
    assert.ok(Number.isFinite(result.annualNet));
  }
});

test("negative inputs are treated as zero", () => {
  const result = calculateProposal(proposal({
    baseSalary: -3000,
    mealAllowanceDaily: -5,
    incomeItems: [{ calculationMode: "fixed", amount: -100, payments: 12, subjectToIrs: true }],
    deductionItems: [{ calculationMode: "fixed", amount: -50, payments: 12 }],
  }), realTable);

  assert.equal(result.annualGross, 0);
  assert.equal(result.annualNet, 0);
  assert.equal(result.irsRate, 0);
});

test("offers with the same annual income get the same IRS rate regardless of payment schedule", () => {
  const fourteenPayments = calculateProposal(proposal({ baseSalary: 3000, salaryMonths: 14 }), realTable);
  const twelvePayments = calculateProposal(proposal({ baseSalary: 3500, salaryMonths: 12 }), realTable);
  const withBonus = calculateProposal(proposal({
    baseSalary: 2500,
    salaryMonths: 14,
    incomeItems: [{ calculationMode: "fixed", amount: 7000, payments: 1, subjectToIrs: true, subjectToSs: true }],
  }), realTable);

  for (const result of [fourteenPayments, twelvePayments, withBonus]) {
    assert.equal(result.annualGross, 42000);
    assert.equal(result.irsRate, 0.1334);
    assert.equal(result.annualNet, 31777.2);
  }
  assert.equal(fourteenPayments.monthlyTaxableIncome, 3000);
});

test("the RNH cap is disabled by default", () => {
  const result = calculateProposal(proposal({ baseSalary: 10000 }));

  assert.equal(result.irsRate, 0.2793);
  assert.equal(result.rnhEnabled, false);
});

test("a proposal's own RNH setting caps its IRS rate and is reported in the result", () => {
  const result = calculateProposal(proposal({ baseSalary: 10000, rnhEnabled: true, rnhLimit: 0.2 }));

  assert.equal(result.irsRate, 0.2);
  assert.equal(result.rnhEnabled, true);
  assert.equal(result.rnhLimit, 0.2);
  assert.equal(result.annualTaxes, -28000);
});

test("RNH applies per proposal, so offers with and without it can be compared", () => {
  const [withRnh, withoutRnh] = [true, false].map((rnhEnabled) => calculateProposal(
    proposal({ baseSalary: 10000, rnhEnabled, rnhLimit: 0.2 }),
  ));

  assert.equal(withRnh.irsRate, 0.2);
  assert.equal(withoutRnh.irsRate, 0.2793);
  assert.ok(withRnh.annualNet > withoutRnh.annualNet);
});

test("only an explicit true enables RNH, and a missing limit falls back to the statutory 20%", () => {
  assert.equal(calculateProposal(proposal({ baseSalary: 10000, rnhEnabled: "true", rnhLimit: 0.1 })).irsRate, 0.2793);

  const withoutLimit = calculateProposal(proposal({ baseSalary: 10000, rnhEnabled: true }));
  assert.equal(withoutLimit.irsRate, 0.2);
  assert.equal(withoutLimit.rnhLimit, 0.2);
});

test("an RNH limit above the calculated rate leaves the rate unchanged", () => {
  const result = calculateProposal(proposal({ baseSalary: 3000, rnhEnabled: true, rnhLimit: 0.2 }));

  assert.equal(result.irsRate, 0.1334);
});

test("income and deduction lines carry the id of the item they come from", () => {
  const result = calculateProposal(proposal({
    baseSalary: 2000,
    incomeItems: [{ id: "income-1", type: "carAllowance", calculationMode: "fixed", amount: 100, payments: 12 }],
    deductionItems: [{ id: "deduction-1", calculationMode: "fixed", amount: 10, payments: 12 }],
  }), grossOnly);

  assert.deepEqual(result.lines.map((line) => line.itemId), [undefined, undefined, undefined, "income-1", "deduction-1"]);
});

test("result lines carry a kind and the user's label instead of display text", () => {
  const result = calculateProposal(proposal({
    baseSalary: 2000,
    mealAllowanceDaily: 12,
    incomeItems: [{ type: "carAllowance", label: "", calculationMode: "fixed", amount: 100, payments: 12 }],
    deductionItems: [{ label: "Seguro", calculationMode: "fixed", amount: 10, payments: 12 }],
  }), grossOnly);

  assert.deepEqual(
    result.lines.map(({ kind, type, label }) => ({ kind, type, label })),
    [
      { kind: LINE_KINDS.baseSalary, type: undefined, label: undefined },
      { kind: LINE_KINDS.mealAllowanceExempt, type: undefined, label: undefined },
      { kind: LINE_KINDS.mealAllowanceTaxable, type: undefined, label: undefined },
      { kind: LINE_KINDS.income, type: "carAllowance", label: "" },
      { kind: LINE_KINDS.deduction, type: undefined, label: "Seguro" },
    ],
  );
});
