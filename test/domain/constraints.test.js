import assert from "node:assert/strict";
import test from "node:test";

import {
  clampToLimit,
  DEDUCTION_ITEM_LIMITS,
  getFieldLimit,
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
