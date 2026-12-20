import assert from "node:assert/strict";
import test from "node:test";

import { irsPt } from "../../src/data/irs-pt-brackets.js";
import {
  clampToLimit,
  DEDUCTION_ITEM_LIMITS,
  getFieldLimit,
  getIrsDependentsLimit,
  getProposalLimits,
  INCOME_ITEM_LIMITS,
  isWithinLimit,
  PROPOSAL_LIMITS,
} from "../../src/domain/constraints.js";

test("getFieldLimit resolves limits by model kind and ignores unknown or inherited fields", () => {
  assert.equal(getFieldLimit("proposal", "salaryMonths"), PROPOSAL_LIMITS.salaryMonths);
  assert.equal(getFieldLimit("proposal", "rnhLimit"), PROPOSAL_LIMITS.rnhLimit);
  assert.equal(getFieldLimit("income", "payments"), INCOME_ITEM_LIMITS.payments);
  assert.equal(getFieldLimit("deduction", "dependents"), DEDUCTION_ITEM_LIMITS.dependents);
  assert.equal(getFieldLimit("proposal", "name"), undefined);
  assert.equal(getFieldLimit("proposal", "constructor"), undefined);
  assert.equal(getFieldLimit("unknown", "amount"), undefined);
});

test("isWithinLimit requires a finite number in range and an integer when specified", () => {
  const months = PROPOSAL_LIMITS.salaryMonths;

  assert.equal(isWithinLimit(14, months), true);
  assert.equal(isWithinLimit(0, months), false);
  assert.equal(isWithinLimit(15, months), false);
  assert.equal(isWithinLimit(12.5, months), false);
  assert.equal(isWithinLimit("12", months), false);
  assert.equal(isWithinLimit(Number.NaN, months), false);
  assert.equal(isWithinLimit(Number.POSITIVE_INFINITY, PROPOSAL_LIMITS.baseSalary), false);
  assert.equal(isWithinLimit(1234.56, PROPOSAL_LIMITS.baseSalary), true);
});

test("clampToLimit turns empty, invalid and out-of-range input into an acceptable value", () => {
  const months = PROPOSAL_LIMITS.salaryMonths;

  assert.equal(clampToLimit("", months), 1);
  assert.equal(clampToLimit("  ", months), 1);
  assert.equal(clampToLimit("abc", months), 1);
  assert.equal(clampToLimit("-3", months), 1);
  assert.equal(clampToLimit("30", months), 14);
  assert.equal(clampToLimit("12.6", months), 13);
  assert.equal(clampToLimit("1500.55", PROPOSAL_LIMITS.baseSalary), 1500.55);
  assert.equal(clampToLimit(1e20, PROPOSAL_LIMITS.baseSalary), PROPOSAL_LIMITS.baseSalary.max);
});

test("the RNH limit is a fraction between 0% and 100%", () => {
  const { rnhLimit } = PROPOSAL_LIMITS;

  assert.equal(isWithinLimit(0.2, rnhLimit), true);
  assert.equal(isWithinLimit(1.5, rnhLimit), false);
  assert.equal(clampToLimit(1.5, rnhLimit), 1);
  assert.equal(clampToLimit(-0.1, rnhLimit), 0);
});

test("every clamped value satisfies its limit", () => {
  const rawInputs = ["", "abc", "-1", "0", "0.5", "7", "99", "1e12", Number.NaN, Number.NEGATIVE_INFINITY];
  const tables = [PROPOSAL_LIMITS, INCOME_ITEM_LIMITS, DEDUCTION_ITEM_LIMITS];

  for (const limits of tables) {
    for (const [field, limit] of Object.entries(limits)) {
      for (const raw of rawInputs) {
        assert.ok(isWithinLimit(clampToLimit(raw, limit), limit), `${field} with ${String(raw)}`);
      }
    }
  }
});

test("each withholding table narrows the number of dependants to what it accepts", () => {
  const dependentsLimits = Object.fromEntries(irsPt.tables.map((table) => {
    const { min, max } = getIrsDependentsLimit(table);
    return [table.id, [min, max]];
  }));

  assert.deepEqual(dependentsLimits, {
    I: [0, 20],
    II: [1, 20],
    III: [0, 20],
    IV: [0, 0],
    V: [1, 20],
    VI: [1, 20],
    VII: [0, 20],
  });
  assert.equal(getIrsDependentsLimit(irsPt.tables[0]).integer, true);
});

test("proposal limits use the dependants limit of the proposal's own withholding table", () => {
  assert.deepEqual(getProposalLimits({ irsTableId: "II" }).irsDependents, { min: 1, max: 20, integer: true });
  assert.deepEqual(getProposalLimits({ irsTableId: "IV" }).irsDependents, { min: 0, max: 0, integer: true });
  // Unknown tables resolve to the default table, which accepts the shared range.
  assert.deepEqual(getProposalLimits({ irsTableId: "XIV" }).irsDependents, { min: 0, max: 20, integer: true });
  assert.equal(getProposalLimits({ irsTableId: "II" }).baseSalary, PROPOSAL_LIMITS.baseSalary);
});

test("getFieldLimit narrows proposal limits only when it is given the proposal", () => {
  assert.equal(getFieldLimit("proposal", "irsDependents"), PROPOSAL_LIMITS.irsDependents);
  assert.equal(getFieldLimit("proposal", "irsDependents", { irsTableId: "IV" }).max, 0);
  assert.equal(getFieldLimit("proposal", "salaryMonths", { irsTableId: "IV" }), PROPOSAL_LIMITS.salaryMonths);
  assert.equal(getFieldLimit("proposal", "constructor", { irsTableId: "IV" }), undefined);
  // Item limits never depend on the proposal.
  assert.equal(getFieldLimit("deduction", "dependents", { irsTableId: "IV" }), DEDUCTION_ITEM_LIMITS.dependents);
});
