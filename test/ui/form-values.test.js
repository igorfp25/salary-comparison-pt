import assert from "node:assert/strict";
import test from "node:test";

import { PROPOSAL_LIMITS } from "../../src/domain/constraints.js";
import {
  controlDisplayValue,
  fractionToPercent,
  percentToFraction,
  readControlValue,
} from "../../src/ui/form-values.js";

// Provides the control properties readControlValue relies on, for a field optionally inside an item row.
function control({ type = "number", name, value = "", checked = false, scale, kind } = {}) {
  return {
    type,
    value,
    checked,
    dataset: scale ? { scale } : {},
    getAttribute: (attribute) => (attribute === "name" ? name : null),
    closest: () => (kind ? { dataset: { kind } } : null),
  };
}

test("fractions and percentages convert without floating-point noise", () => {
  assert.equal(fractionToPercent(0.2), 20);
  assert.equal(fractionToPercent(0.07), 7);
  assert.equal(fractionToPercent(0.1234), 12.34);
  assert.equal(percentToFraction("20"), 0.2);
  assert.equal(percentToFraction("12.345"), 0.1235, "rounded to the input's two decimals");
  assert.ok(Number.isNaN(percentToFraction("")));
  assert.ok(Number.isNaN(percentToFraction("abc")));
});

test("checkboxes, text fields and selects are read as typed", () => {
  assert.equal(readControlValue(control({ type: "checkbox", name: "rnhEnabled", checked: true })), true);
  assert.equal(readControlValue(control({ type: "text", name: "name", value: "Offer" })), "Offer");
  assert.equal(readControlValue(control({ type: "select-one", name: "type", value: "carAllowance" })), "carAllowance");
});

test("number fields are clamped to the limits of the model they belong to", () => {
  assert.equal(readControlValue(control({ name: "salaryMonths", value: "30" })), 14);
  assert.equal(readControlValue(control({ name: "baseSalary", value: "" })), 0);
  assert.equal(readControlValue(control({ name: "payments", value: "30", kind: "income" })), 24);
  assert.equal(readControlValue(control({ name: "dependents", value: "-2", kind: "deduction" })), 0);
});

test("percentage fields are stored as clamped fractions and shown as percentages again", () => {
  const rnhLimit = control({ name: "rnhLimit", value: "15.5", scale: "percent" });
  assert.equal(readControlValue(rnhLimit), 0.155);
  assert.equal(controlDisplayValue(rnhLimit, 0.155), 15.5);

  assert.equal(readControlValue(control({ name: "rnhLimit", value: "150", scale: "percent" })), PROPOSAL_LIMITS.rnhLimit.max);
  assert.equal(readControlValue(control({ name: "rnhLimit", value: "", scale: "percent" })), PROPOSAL_LIMITS.rnhLimit.min);
});

test("number fields without a percentage scale are shown as stored", () => {
  assert.equal(controlDisplayValue(control({ name: "baseSalary" }), 1500.5), 1500.5);
});

test("the number of dependants is clamped to what the proposal's withholding table accepts", () => {
  const dependents = (value, irsTableId) => readControlValue(control({ name: "irsDependents", value }), { irsTableId });

  assert.equal(dependents("0", "II"), 1);
  assert.equal(dependents("3", "IV"), 0);
  assert.equal(dependents("25", "I"), 20);
  assert.equal(dependents("2.4", "III"), 2);
  assert.equal(dependents("", "V"), 1);
});

test("without the proposal, the number of dependants uses the shared limit", () => {
  const { irsDependents } = PROPOSAL_LIMITS;

  assert.equal(readControlValue(control({ name: "irsDependents", value: "0" })), irsDependents.min);
  assert.equal(readControlValue(control({ name: "irsDependents", value: "99" })), irsDependents.max);
});
