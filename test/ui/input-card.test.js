import assert from "node:assert/strict";
import test from "node:test";

import { PROPOSAL_LIMITS } from "../../src/domain/constraints.js";
import { createDeductionItem, createIncomeItem, createProposal } from "../../src/domain/proposal.js";
import { renderInputCard } from "../../src/ui/input-card.js";

test("numeric inputs expose the shared domain limits as browser hints", () => {
  const proposal = createProposal("Offer");
  proposal.incomeItems = [createIncomeItem("carAllowance")];
  // The dependents field is only shown for family health insurance.
  proposal.deductionItems = [{ ...createDeductionItem(), calculationMode: "healthInsuranceFamily" }];
  const form = { innerHTML: "" };

  renderInputCard(form, proposal);

  const { salaryMonths, baseSalary } = PROPOSAL_LIMITS;
  assert.match(form.innerHTML, new RegExp(`name="salaryMonths" type="number" min="${salaryMonths.min}" max="${salaryMonths.max}" step="1"`));
  assert.match(form.innerHTML, new RegExp(`name="baseSalary" type="number" min="${baseSalary.min}" max="${baseSalary.max}" step="0.01"`));
  assert.match(form.innerHTML, /name="payments" type="number" min="1" max="24" step="1"/);
  assert.match(form.innerHTML, /name="dependents" type="number" min="0" max="20" step="1"/);
});

test("input card escapes item identifiers, labels and the proposal name", () => {
  const injected = "\"><img src=x onerror=alert(1)>";
  const proposal = createProposal(injected);
  proposal.incomeItems = [{ ...createIncomeItem("carAllowance"), id: injected, label: injected }];
  proposal.deductionItems = [{ ...createDeductionItem(), id: injected, label: injected }];
  const form = { innerHTML: "" };

  renderInputCard(form, proposal);

  assert.doesNotMatch(form.innerHTML, /<img/);
  assert.match(form.innerHTML, /data-kind="income" data-id="&quot;&gt;&lt;img/);
  assert.match(form.innerHTML, /data-kind="deduction" data-id="&quot;&gt;&lt;img/);
});
