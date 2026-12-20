import assert from "node:assert/strict";
import test from "node:test";

import { calculateProposal } from "../../src/calculator.js";
import { PROPOSAL_LIMITS } from "../../src/domain/constraints.js";
import { createDeductionItem, createIncomeItem, createProposal } from "../../src/domain/proposal.js";
import { pt } from "../../src/i18n/pt.js";
import { formatMoney } from "../../src/ui/format.js";
import { renderInputCard, updateItemTotals } from "../../src/ui/input-card.js";

function render(proposal, result) {
  const form = { innerHTML: "" };
  renderInputCard(form, proposal, result);
  return form.innerHTML;
}

test("numeric inputs expose the shared domain limits as browser hints", () => {
  const proposal = createProposal("Offer");
  proposal.incomeItems = [createIncomeItem("carAllowance")];
  // The dependents field is only shown for family health insurance.
  proposal.deductionItems = [{ ...createDeductionItem(), calculationMode: "healthInsuranceFamily" }];

  const html = render(proposal);

  const { salaryMonths, baseSalary } = PROPOSAL_LIMITS;
  assert.match(html, new RegExp(`name="salaryMonths" type="number" min="${salaryMonths.min}" max="${salaryMonths.max}" step="1"`));
  assert.match(html, new RegExp(`name="baseSalary" type="number" min="${baseSalary.min}" max="${baseSalary.max}" step="0.01"`));
  assert.match(html, /name="payments" type="number" min="1" max="24" step="1"/);
  assert.match(html, /name="dependents" type="number" min="0" max="20" step="1"/);
});

test("input card escapes item identifiers, labels and the proposal name", () => {
  const injected = "\"><img src=x onerror=alert(1)>";
  const proposal = createProposal(injected);
  proposal.incomeItems = [{ ...createIncomeItem("carAllowance"), id: injected, label: injected }];
  proposal.deductionItems = [{ ...createDeductionItem(), id: injected, label: injected }];

  const html = render(proposal);

  assert.doesNotMatch(html, /<img/);
  assert.match(html, /data-kind="income" data-id="&quot;&gt;&lt;img/);
  assert.match(html, /data-kind="deduction" data-id="&quot;&gt;&lt;img/);
});

test("the editor groups its fields into labelled rows", () => {
  const html = render(createProposal("Offer"));

  for (const title of [pt.editorGroups.proposal, pt.editorGroups.baseSalary, pt.editorGroups.mealAllowance, pt.editorGroups.taxRegime, pt.sections.income, pt.sections.deductions]) {
    assert.ok(html.includes(`>${title}</h3>`), title);
  }
  assert.match(html, /<div class="editor-row" role="group" aria-labelledby="editor-tax-regime-title">/);
});

test("the meal payment method is a radio group with the selected method checked", () => {
  const html = render({ ...createProposal("Offer"), mealAllowancePaymentMethod: "cash" });

  assert.match(html, /<legend>Benefício pago em<\/legend>/);
  assert.match(html, /name="mealAllowancePaymentMethod" value="card">/);
  assert.match(html, /name="mealAllowancePaymentMethod" value="cash" checked>/);
  assert.ok(html.includes(formatMoney(6.15)), "shows the cash tax-free limit");
});

test("money and percentage inputs show their unit next to the value", () => {
  const proposal = createProposal("Offer");
  proposal.incomeItems = [createIncomeItem("annualBonus")];

  const html = render(proposal);

  assert.match(html, /name="baseSalary"[^>]*><span class="input-unit" aria-hidden="true">€<\/span>/);
  assert.match(html, /name="amount"[^>]*><span class="input-unit" aria-hidden="true">%<\/span>/);
});

test("the RNH limit is shown as a percentage and can only be edited when RNH is enabled", () => {
  const disabled = render({ ...createProposal("Offer"), rnhEnabled: false, rnhLimit: 0.2 });
  assert.match(disabled, /name="rnhEnabled" type="checkbox">/);
  assert.match(disabled, /name="rnhLimit" type="number" data-scale="percent" min="0" max="100" step="0.01" value="20" disabled>/);

  const enabled = render({ ...createProposal("Offer"), rnhEnabled: true, rnhLimit: 0.155 });
  assert.match(enabled, /name="rnhEnabled" type="checkbox" checked>/);
  assert.match(enabled, /name="rnhLimit" type="number" data-scale="percent" min="0" max="100" step="0.01" value="15.5">/);
});

test("the statutory Social Security rate is shown next to RNH but cannot be edited", () => {
  const html = render(createProposal("Offer"));

  assert.match(html, /<p class="field-note">Segurança Social: <strong>11%<\/strong> \(igual para todas as propostas\)<\/p>/);
  assert.doesNotMatch(html, /name="socialSecurityRate"/);
});

// The app finds these actions by name to add and remove items and to move the focus afterwards.
test("item lists show an empty state until items are added, and offer add and remove actions", () => {
  const empty = render(createProposal("Offer"));
  assert.ok(empty.includes(pt.sections.incomeEmpty));
  assert.ok(empty.includes(pt.sections.deductionsEmpty));
  assert.match(empty, /data-action="add-income"/);
  assert.match(empty, /data-action="add-deduction"/);

  const withItems = render({
    ...createProposal("Offer"),
    incomeItems: [createIncomeItem("carAllowance")],
    deductionItems: [createDeductionItem()],
  });
  assert.ok(!withItems.includes(pt.sections.incomeEmpty));
  assert.ok(!withItems.includes(pt.sections.deductionsEmpty));
  assert.match(withItems, /data-action="remove-income"/);
  assert.match(withItems, /data-action="remove-deduction"/);
});

test("items show the fields of their calculation mode, with their current choices selected", () => {
  const proposal = createProposal("Offer");
  proposal.incomeItems = [{ ...createIncomeItem("carAllowance"), calculationMode: "familyMember", familyMembers: 3 }];
  proposal.deductionItems = [{ ...createDeductionItem(), calculationMode: "healthInsuranceFamily", dependents: 2 }];

  const html = render(proposal);

  assert.match(html, /<option value="carAllowance" selected>/);
  assert.match(html, /<option value="familyMember" selected>/);
  assert.match(html, /name="familyMembers" type="number"[^>]*value="3"/);
  // A car allowance is subject to IRS but not to Social Security by default.
  assert.match(html, /name="subjectToIrs" type="checkbox" checked>/);
  assert.match(html, /name="subjectToSs" type="checkbox">/);
  assert.match(html, /<option value="healthInsuranceFamily" selected>/);
  assert.match(html, /name="dependentAmount" type="number"/);
  assert.match(html, /name="dependents" type="number"[^>]*value="2"/);
});

test("income and deduction items show their calculated annual totals", () => {
  const proposal = { ...createProposal("Offer"), baseSalary: 2000 };
  const income = { ...createIncomeItem("carAllowance"), amount: 100 };
  const deduction = { ...createDeductionItem(), amount: 25 };
  proposal.incomeItems = [income];
  proposal.deductionItems = [deduction];

  const html = render(proposal, calculateProposal(proposal));

  assert.ok(html.includes(`data-item-total="${income.id}">${formatMoney(1200)}<`));
  assert.ok(html.includes(`data-item-total="${deduction.id}">${formatMoney(300)}<`));
});

test("item totals can be refreshed while typing without re-rendering the fields", () => {
  const proposal = { ...createProposal("Offer"), incomeItems: [{ ...createIncomeItem("carAllowance"), amount: 50 }] };
  const [item] = proposal.incomeItems;
  const total = { dataset: { itemTotal: item.id }, textContent: "" };
  const missing = { dataset: { itemTotal: "removed-item" }, textContent: "" };
  const form = { querySelectorAll: () => [total, missing] };

  updateItemTotals(form, calculateProposal(proposal));

  assert.equal(total.textContent, formatMoney(600));
  assert.equal(missing.textContent, formatMoney(0));
});
