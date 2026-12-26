import assert from "node:assert/strict";
import test from "node:test";

import {
  cloneProposal,
  createDeductionItem,
  createIncomeItem,
  createProposal,
  irsProfileForTable,
} from "../../src/domain/proposal.js";

test("proposal factories create independent proposals and item defaults", () => {
  const proposal = createProposal("Offer A");
  const income = createIncomeItem("annualBonus");
  const deduction = createDeductionItem();

  assert.equal(proposal.name, "Offer A");
  assert.equal(proposal.salaryMonths, 14);
  assert.notEqual(createProposal().id, proposal.id);
  assert.deepEqual(
    [income.calculationMode, income.payments, income.subjectToIrs, income.subjectToSs],
    ["baseSalaryPercentage", 1, true, true],
  );
  assert.equal(deduction.calculationMode, "fixed");
  assert.equal(deduction.payments, 12);
});

test("a car allowance is subject to both IRS and Social Security by default", () => {
  const income = createIncomeItem("carAllowance");

  assert.equal(income.subjectToIrs, true);
  assert.equal(income.subjectToSs, true);
});

test("cloning a proposal keeps its name and creates new identifiers for the proposal and its items", () => {
  const proposal = createProposal("Original");
  proposal.incomeItems = [createIncomeItem("carAllowance")];
  proposal.deductionItems = [createDeductionItem()];
  const clone = cloneProposal(proposal);

  assert.equal(clone.name, "Original");
  assert.notEqual(clone.id, proposal.id);
  assert.notEqual(clone.incomeItems[0].id, proposal.incomeItems[0].id);
  assert.notEqual(clone.deductionItems[0].id, proposal.deductionItems[0].id);
  assert.equal(clone.incomeItems[0].amount, proposal.incomeItems[0].amount);
});

test("proposals have no built-in display name so callers supply localised text", () => {
  assert.equal(createProposal().name, "");
});

test("new proposals have the RNH cap turned off, with the statutory 20% limit ready to enable", () => {
  const proposal = createProposal("Offer");

  assert.equal(proposal.rnhEnabled, false);
  assert.equal(proposal.rnhLimit, 0.2);
});

test("cloning a proposal keeps its own RNH settings", () => {
  const proposal = { ...createProposal("Original"), rnhEnabled: true, rnhLimit: 0.15 };
  const clone = cloneProposal(proposal);

  assert.equal(clone.rnhEnabled, true);
  assert.equal(clone.rnhLimit, 0.15);
});

test("new proposals use the default withholding table, Tabela I, without dependants", () => {
  const proposal = createProposal("Offer");

  assert.equal(proposal.irsTableId, "I");
  assert.equal(proposal.irsDependents, 0);
});

test("cloning a proposal keeps its withholding table and dependants", () => {
  const proposal = { ...createProposal("Original"), irsTableId: "III", irsDependents: 2 };
  const clone = cloneProposal(proposal);

  assert.equal(clone.irsTableId, "III");
  assert.equal(clone.irsDependents, 2);
});

test("switching withholding tables keeps the dependants when the new table accepts them", () => {
  assert.deepEqual(irsProfileForTable("III", 2), { irsTableId: "III", irsDependents: 2 });
  assert.deepEqual(irsProfileForTable("VII", 0), { irsTableId: "VII", irsDependents: 0 });
});

test("switching withholding tables adjusts the dependants to what the new table accepts", () => {
  // Tables "com um ou mais dependentes" need at least one; the table "sem dependentes" has none.
  assert.deepEqual(irsProfileForTable("II", 0), { irsTableId: "II", irsDependents: 1 });
  assert.deepEqual(irsProfileForTable("VI", 0), { irsTableId: "VI", irsDependents: 1 });
  assert.deepEqual(irsProfileForTable("IV", 2), { irsTableId: "IV", irsDependents: 0 });
  assert.deepEqual(irsProfileForTable("I", 25), { irsTableId: "I", irsDependents: 20 });
});

test("an unknown withholding table resolves to the default table", () => {
  assert.deepEqual(irsProfileForTable("XIV", 1), { irsTableId: "I", irsDependents: 1 });
});
