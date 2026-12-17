import assert from "node:assert/strict";
import test from "node:test";

import { createDeductionItem, createIncomeItem, createProposal } from "../../src/domain/proposal.js";
import { renderInputCard } from "../../src/ui/input-card.js";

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
