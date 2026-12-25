import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { calculateProposal } from "../../src/calculator.js";
import { irsPt } from "../../src/data/irs-pt-brackets.js";
import { PROPOSAL_LIMITS } from "../../src/domain/constraints.js";
import { createDeductionItem, createIncomeItem, createProposal } from "../../src/domain/proposal.js";
import { en } from "../../src/i18n/en.js";
import { setLanguage } from "../../src/i18n/language.js";
import { pt } from "../../src/i18n/pt.js";
import { formatMoney } from "../../src/ui/format.js";
import { irsTableLabel } from "../../src/ui/irs-table-display.js";
import { renderInputCard, updateItemTotals } from "../../src/ui/input-card.js";

afterEach(() => setLanguage("pt"));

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

test("the tax regime is the first row after the proposal name", () => {
  const html = render(createProposal("Offer"));
  const rows = [...html.matchAll(/class="editor-row" role="group" aria-labelledby="editor-([a-z-]+)-title"/g)].map((match) => match[1]);

  assert.deepEqual(rows, ["proposal", "tax-regime", "base-salary", "meal-allowance", "income", "deductions"]);
});

test("the withholding table list offers every table in the data file, with the proposal's own selected", () => {
  const html = render({ ...createProposal("Offer"), irsTableId: "III" });
  const list = html.match(/<select id="irs-table-id" name="irsTableId">(.*?)<\/select>/s)?.[1] ?? "";
  const options = [...list.matchAll(/<option value="([^"]*)"( selected)?>([^<]*)<\/option>/g)];

  assert.deepEqual(options.map((option) => option[1]), irsPt.tables.map((table) => table.id));
  assert.deepEqual(options.map((option) => option[3]), irsPt.tables.map(irsTableLabel));
  assert.deepEqual(options.filter((option) => option[2]).map((option) => option[1]), ["III"]);
  assert.ok(list.includes(">Tabela III - Casado, único titular<"));
});

test("the withholding table list is labelled and has a button that opens the selected table's details", () => {
  const html = render(createProposal("Offer"));

  assert.match(html, /<label for="irs-table-id">Tabela de retenção na fonte<\/label>/);
  assert.match(html, /<button type="button" class="secondary icon-button" data-action="show-irs-table" aria-haspopup="dialog" aria-label="Ver os escalões da tabela selecionada"/);
});

test("the dependants field follows what the proposal's withholding table accepts", () => {
  const html = (irsTableId, irsDependents) => render({ ...createProposal("Offer"), irsTableId, irsDependents });

  assert.match(html("I", 2), /<label class="irs-dependents-field">N\.º de dependentes<input name="irsDependents" type="number" min="0" max="20" step="1" value="2">/);
  assert.match(html("II", 1), /name="irsDependents" type="number" min="1" max="20" step="1" value="1">/);
  // Tabela IV has no dependants, so the field stays at zero and cannot be edited.
  assert.match(html("IV", 0), /name="irsDependents" type="number" min="0" max="0" step="1" value="0" disabled>/);
});

test("the editor follows the active language", () => {
  setLanguage("en");
  const html = render({
    ...createProposal("Offer"),
    incomeItems: [createIncomeItem("carAllowance")],
    deductionItems: [createDeductionItem()],
  });

  for (const title of [en.editorGroups.proposal, en.editorGroups.baseSalary, en.editorGroups.mealAllowance, en.editorGroups.taxRegime, en.sections.income, en.sections.deductions]) {
    assert.ok(html.includes(`>${title}</h3>`), title);
  }
  assert.ok(html.includes(">Table III - Married, single earner</option>"));
  assert.ok(html.includes("€10.46 per day"));
  assert.ok(html.includes("Social Security: <strong>11%</strong>"));
  assert.ok(html.includes(`>${en.incomeTypes.carAllowance}</option>`));
  assert.ok(html.includes(`placeholder="${en.deduction.labelPlaceholder}"`));
});
