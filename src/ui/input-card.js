import { LINE_KINDS } from "../calculator.js";
import { DEDUCTION_ITEM_LIMITS, INCOME_ITEM_LIMITS, PROPOSAL_LIMITS } from "../domain/constraints.js";
import { INCOME_TYPES, MEAL_ALLOWANCE_PAYMENT_METHODS } from "../domain/proposal.js";
import { getMealTaxFreeDailyLimit } from "../data/meal-allowance-pt.js";
import { socialSecurityPt } from "../data/social-security-pt.js";
import { formatMessage } from "../i18n/format-message.js";
import { pt } from "../i18n/pt.js";
import { formatMoney, formatPercent } from "./format.js";
import { fractionToPercent, PERCENT_SCALE } from "./form-values.js";
import { escapeHtml } from "./html.js";
import { renderSegmentedControl } from "./segmented-control.js";

// Creates numeric inputs whose browser hints mirror the domain limits enforced on input and import.
const numberInput = (name, value, limits, unit = "") => {
  const limit = limits[name];
  return withUnit(`<input name="${name}" type="number" min="${limit.min}" max="${limit.max}" step="${limit.integer ? 1 : 0.01}" value="${value}">`, unit);
};

// Shows a fraction stored in the model (0.2) as the percentage users type (20). The scale
// attribute tells the form to convert typed values back before storing them.
const percentInput = (name, fraction, limits, disabled) => {
  const limit = limits[name];
  return withUnit(`<input name="${name}" type="number" data-scale="${PERCENT_SCALE}" min="${fractionToPercent(limit.min)}" max="${fractionToPercent(limit.max)}" step="0.01" value="${fractionToPercent(fraction)}"${disabled ? " disabled" : ""}>`, pt.units.percent);
};

const field = (label, input) => `<label>${label}${input}</label>`;

const readOnlyField = (label, value) => field(label, `<output class="read-only-value">${value}</output>`);

/**
 * Renders the editor for one proposal: a row per group of settings, followed by the dynamic
 * income and deduction items, each with its calculated annual total.
 *
 * @param {{ innerHTML: string }} form - The proposal form element.
 * @param {object} proposal - The proposal being edited.
 * @param {object} [result] - The proposal's result from calculateProposal, for the item totals.
 */
export function renderInputCard(form, proposal, result) {
  // Re-rendering from state keeps the dynamic rows and their values in sync after every change.
  const itemTotals = annualItemTotals(result);
  form.innerHTML = `
    ${editorRow("proposal", pt.editorGroups.proposal, fieldGrid(field(pt.proposal.name, `<input name="name" type="text" autocomplete="off" value="${escapeHtml(proposal.name)}">`)))}
    ${editorRow("base-salary", pt.editorGroups.baseSalary, fieldGrid(`
      ${field(pt.proposal.baseSalary, numberInput("baseSalary", proposal.baseSalary, PROPOSAL_LIMITS, pt.units.euro))}
      ${field(pt.proposal.salaryMonths, numberInput("salaryMonths", proposal.salaryMonths, PROPOSAL_LIMITS))}
    `))}
    ${editorRow("meal-allowance", pt.editorGroups.mealAllowance, fieldGrid(mealAllowanceFields(proposal)))}
    ${editorRow("tax-regime", pt.editorGroups.taxRegime, fieldGrid(taxRegimeFields(proposal)), pt.editorGroups.taxRegimeDescription)}
    ${editorRow("income", pt.sections.income, `
      <div id="income-items" class="item-list">
        ${proposal.incomeItems.map((item) => renderIncomeItem(item, itemTotals)).join("") || emptyState(pt.sections.incomeEmpty)}
      </div>
      <button class="add-row" type="button" data-action="add-income">+ ${pt.income.add}</button>
    `, pt.sections.incomeDescription)}
    ${editorRow("deductions", pt.sections.deductions, `
      <div id="deduction-items" class="item-list">
        ${proposal.deductionItems.map((item) => renderDeductionItem(item, itemTotals)).join("") || emptyState(pt.sections.deductionsEmpty)}
      </div>
      <button class="add-row" type="button" data-action="add-deduction">+ ${pt.deduction.add}</button>
    `, pt.deduction.note)}
  `;
}

/**
 * Refreshes the annual totals shown on the income and deduction items while the user types,
 * without re-rendering the editor's fields.
 *
 * @param {{ querySelectorAll: Function }} form - The proposal form element.
 * @param {object} [result] - The edited proposal's result from calculateProposal.
 */
export function updateItemTotals(form, result) {
  const itemTotals = annualItemTotals(result);
  form.querySelectorAll("[data-item-total]").forEach((total) => {
    total.textContent = formatMoney(itemTotals.get(total.dataset.itemTotal) ?? 0);
  });
}

function mealAllowanceFields(proposal) {
  const taxFreeDailyLimit = getMealTaxFreeDailyLimit(proposal.mealAllowancePaymentMethod);
  return `
    ${field(pt.proposal.mealAllowanceDaily, numberInput("mealAllowanceDaily", proposal.mealAllowanceDaily, PROPOSAL_LIMITS, pt.units.euro))}
    ${field(pt.proposal.mealAllowanceMonths, numberInput("mealAllowanceMonths", proposal.mealAllowanceMonths, PROPOSAL_LIMITS))}
    <div class="field-row">
      ${renderSegmentedControl({
        name: "mealAllowancePaymentMethod",
        legend: pt.proposal.mealAllowancePaymentMethod,
        choices: MEAL_ALLOWANCE_PAYMENT_METHODS.map((method) => [method, pt.mealAllowancePaymentMethod[method]]),
        selectedValue: proposal.mealAllowancePaymentMethod,
      })}
      ${readOnlyField(pt.proposal.mealTaxFreeDailyLimit, formatMessage(pt.proposal.mealTaxFreeDailyLimitValue, { limit: formatMoney(taxFreeDailyLimit) }))}
    </div>
  `;
}

// The RNH cap is set per proposal; the Social Security rate is statutory and the same for all
// proposals, so it is stated here for context but cannot be edited.
function taxRegimeFields(proposal) {
  const socialSecurityRate = `<strong>${formatPercent(socialSecurityPt.employeeRate)}</strong>`;
  return `
    <label class="toggle-row toggle-field"><input name="rnhEnabled" type="checkbox"${proposal.rnhEnabled ? " checked" : ""}>${pt.proposal.rnhEnabled}</label>
    ${field(pt.proposal.rnhLimit, percentInput("rnhLimit", proposal.rnhLimit, PROPOSAL_LIMITS, !proposal.rnhEnabled))}
    <p class="field-note">${formatMessage(pt.proposal.socialSecurityRate, { rate: socialSecurityRate })}</p>
  `;
}

// Renders one additional-income row and its applicable calculation controls.
function renderIncomeItem(item, itemTotals) {
  return `
    <fieldset class="entry-row" data-kind="income" data-id="${escapeHtml(item.id)}">
      <legend>${pt.income.legend}</legend>
      <div class="entry-main-grid">
        ${field(pt.income.type, select("type", item.type, INCOME_TYPES.map((type) => [type, pt.incomeTypes[type]])))}
        ${field(pt.income.label, `<input name="label" type="text" placeholder="${pt.income.labelPlaceholder}" value="${escapeHtml(item.label)}">`)}
        ${field(pt.income.calculation, select("calculationMode", item.calculationMode, [["fixed", pt.calculationModes.fixed], ["baseSalaryPercentage", pt.calculationModes.baseSalaryPercentage], ["monthlyBaseSalaryPercentage", pt.calculationModes.monthlyBaseSalaryPercentage], ["familyMember", pt.calculationModes.familyMember]]))}
        ${incomeCalculationFields(item)}
        ${field(pt.income.payments, numberInput("payments", item.payments, INCOME_ITEM_LIMITS))}
      </div>
      <div class="entry-options">
        <label class="toggle-row"><input name="subjectToIrs" type="checkbox"${item.subjectToIrs ? " checked" : ""}>${pt.income.irs}</label>
        <label class="toggle-row"><input name="subjectToSs" type="checkbox"${item.subjectToSs ? " checked" : ""}>${pt.income.ss}</label>
        ${itemTotal(pt.income.annualTotal, item.id, itemTotals)}
        <button type="button" class="text-button danger" data-action="remove-income">${pt.income.remove}</button>
      </div>
    </fieldset>
  `;
}

// Shows only the fields needed by the selected income calculation mode.
function incomeCalculationFields(item) {
  if (item.calculationMode === "baseSalaryPercentage") {
    return field(pt.income.annualRate, numberInput("amount", item.amount, INCOME_ITEM_LIMITS, pt.units.percent));
  }
  if (item.calculationMode === "monthlyBaseSalaryPercentage") {
    return field(pt.income.monthlyRate, numberInput("amount", item.amount, INCOME_ITEM_LIMITS, pt.units.percent));
  }
  if (item.calculationMode === "familyMember") {
    return `${field(pt.income.memberAmount, numberInput("amount", item.amount, INCOME_ITEM_LIMITS, pt.units.euro))}${field(pt.income.familyMembers, numberInput("familyMembers", item.familyMembers, INCOME_ITEM_LIMITS))}`;
  }
  return field(pt.income.amount, numberInput("amount", item.amount, INCOME_ITEM_LIMITS, pt.units.euro));
}

// Renders one deduction row, including the extra fields required for family insurance.
function renderDeductionItem(item, itemTotals) {
  const isFamily = item.calculationMode === "healthInsuranceFamily";
  const amountField = item.calculationMode === "baseSalaryPercentage"
    ? field(pt.deduction.rate, numberInput("amount", item.amount, DEDUCTION_ITEM_LIMITS, pt.units.percent))
    : field(pt.deduction.amount, numberInput("amount", item.amount, DEDUCTION_ITEM_LIMITS, pt.units.euro));
  const calculationFields = isFamily
    ? `${field(pt.deduction.memberAmount, numberInput("amount", item.amount, DEDUCTION_ITEM_LIMITS, pt.units.euro))}${field(pt.deduction.dependentAmount, numberInput("dependentAmount", item.dependentAmount, DEDUCTION_ITEM_LIMITS, pt.units.euro))}${field(pt.deduction.dependents, numberInput("dependents", item.dependents, DEDUCTION_ITEM_LIMITS))}`
    : amountField;

  return `
    <fieldset class="entry-row" data-kind="deduction" data-id="${escapeHtml(item.id)}">
      <legend>${pt.deduction.legend}</legend>
      <div class="entry-main-grid">
        ${field(pt.deduction.label, `<input name="label" type="text" placeholder="${pt.deduction.labelPlaceholder}" value="${escapeHtml(item.label)}">`)}
        ${field(pt.deduction.calculation, select("calculationMode", item.calculationMode, [["fixed", pt.calculationModes.fixed], ["baseSalaryPercentage", pt.calculationModes.baseSalaryPercentage], ["healthInsuranceFamily", pt.calculationModes.healthInsuranceFamily]]))}
        ${calculationFields}
        ${field(pt.deduction.payments, numberInput("payments", item.payments, DEDUCTION_ITEM_LIMITS))}
      </div>
      <div class="entry-options">
        ${itemTotal(pt.deduction.annualTotal, item.id, itemTotals)}
        <button type="button" class="text-button danger" data-action="remove-deduction">${pt.deduction.remove}</button>
      </div>
    </fieldset>
  `;
}

// Maps each income and deduction item to its calculated annual amount. Deductions are shown as
// positive amounts, the way users entered them.
function annualItemTotals(result) {
  const itemLines = (result?.lines ?? []).filter((line) => line.itemId !== undefined);
  return new Map(itemLines.map((line) => [
    line.itemId,
    line.kind === LINE_KINDS.deduction ? -line.annualNet : line.annualGross,
  ]));
}

function itemTotal(label, itemId, itemTotals) {
  return `<span class="entry-total">${label} <strong data-item-total="${escapeHtml(itemId)}">${formatMoney(itemTotals.get(itemId) ?? 0)}</strong></span>`;
}

// Appends a unit after the number, inside the input's frame; it is visual only, since every label
// already names the unit.
function withUnit(input, unit) {
  if (!unit) return input;
  return `<span class="input-with-unit">${input}<span class="input-unit" aria-hidden="true">${unit}</span></span>`;
}

// Builds a select control while retaining the item's currently selected value.
function select(name, currentValue, options) {
  return `<select name="${name}">${options.map(([value, label]) => `<option value="${value}"${value === currentValue ? " selected" : ""}>${label}</option>`).join("")}</select>`;
}

// One labelled group of settings: its title and description on the left, its fields on the right.
function editorRow(id, title, content, description = "") {
  const headingId = `editor-${id}-title`;
  return `
    <div class="editor-row" role="group" aria-labelledby="${headingId}">
      <div class="editor-row-heading">
        <h3 id="${headingId}">${title}</h3>
        ${description ? `<p>${description}</p>` : ""}
      </div>
      <div class="editor-row-content">${content}</div>
    </div>
  `;
}

function fieldGrid(fields) {
  return `<div class="field-grid">${fields}</div>`;
}

function emptyState(message) {
  return `<p class="empty-state">${message}</p>`;
}
