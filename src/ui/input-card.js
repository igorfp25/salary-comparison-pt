import { LINE_KINDS } from "../calculator.js";
import { irsPt } from "../data/irs-pt-brackets.js";
import { DEDUCTION_ITEM_LIMITS, getProposalLimits, INCOME_ITEM_LIMITS } from "../domain/constraints.js";
import { INCOME_TYPES, MEAL_ALLOWANCE_PAYMENT_METHODS } from "../domain/proposal.js";
import { getMealTaxFreeDailyLimit } from "../data/meal-allowance-pt.js";
import { socialSecurityPt } from "../data/social-security-pt.js";
import { formatMessage } from "../i18n/format-message.js";
import { getMessages } from "../i18n/language.js";
import { formatMoney, formatPercent } from "./format.js";
import { fractionToPercent, PERCENT_SCALE } from "./form-values.js";
import { escapeHtml } from "./html.js";
import { irsTableLabel } from "./irs-table-display.js";
import { renderSegmentedControl } from "./segmented-control.js";

// The editor shows one proposal at a time, so this identifier is unique on the page.
const IRS_TABLE_SELECT_ID = "irs-table-id";

const INFO_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5"></path><path d="M12 8h.01"></path></svg>';

// Creates numeric inputs whose browser hints mirror the domain limits enforced on input and import.
const numberInput = (name, value, limits, unit = "", disabled = false) => {
  const limit = limits[name];
  return withUnit(`<input name="${name}" type="number" min="${limit.min}" max="${limit.max}" step="${limit.integer ? 1 : 0.01}" value="${value}"${disabled ? " disabled" : ""}>`, unit);
};

// Shows a fraction stored in the model (0.2) as the percentage users type (20). The scale
// attribute tells the form to convert typed values back before storing them.
const percentInput = (name, fraction, limits, disabled) => {
  const limit = limits[name];
  return withUnit(`<input name="${name}" type="number" data-scale="${PERCENT_SCALE}" min="${fractionToPercent(limit.min)}" max="${fractionToPercent(limit.max)}" step="0.01" value="${fractionToPercent(fraction)}"${disabled ? " disabled" : ""}>`, getMessages().units.percent);
};

const field = (label, input, className = "") => `<label${className ? ` class="${className}"` : ""}>${label}${input}</label>`;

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
  const copy = getMessages();
  // Re-rendering from state keeps the dynamic rows and their values in sync after every change.
  const itemTotals = annualItemTotals(result);
  const limits = getProposalLimits(proposal);
  // The tax regime comes right after the name: the household situation applies to every amount below.
  form.innerHTML = `
    ${editorRow("proposal", copy.editorGroups.proposal, fieldGrid(field(copy.proposal.name, `<input name="name" type="text" autocomplete="off" value="${escapeHtml(proposal.name)}">`)))}
    ${editorRow("tax-regime", copy.editorGroups.taxRegime, fieldGrid(taxRegimeFields(proposal, limits)), copy.editorGroups.taxRegimeDescription)}
    ${editorRow("base-salary", copy.editorGroups.baseSalary, fieldGrid(`
      ${field(copy.proposal.baseSalary, numberInput("baseSalary", proposal.baseSalary, limits, copy.units.euro))}
      ${field(copy.proposal.salaryMonths, numberInput("salaryMonths", proposal.salaryMonths, limits))}
    `))}
    ${editorRow("meal-allowance", copy.editorGroups.mealAllowance, fieldGrid(mealAllowanceFields(proposal, limits)))}
    ${editorRow("income", copy.sections.income, `
      <div id="income-items" class="item-list">
        ${proposal.incomeItems.map((item) => renderIncomeItem(item, itemTotals)).join("") || emptyState(copy.sections.incomeEmpty)}
      </div>
      <button class="add-row" type="button" data-action="add-income">+ ${copy.income.add}</button>
    `, copy.sections.incomeDescription)}
    ${editorRow("deductions", copy.sections.deductions, `
      <div id="deduction-items" class="item-list">
        ${proposal.deductionItems.map((item) => renderDeductionItem(item, itemTotals)).join("") || emptyState(copy.sections.deductionsEmpty)}
      </div>
      <button class="add-row" type="button" data-action="add-deduction">+ ${copy.deduction.add}</button>
    `, copy.deduction.note)}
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

function mealAllowanceFields(proposal, limits) {
  const copy = getMessages();
  const taxFreeDailyLimit = getMealTaxFreeDailyLimit(proposal.mealAllowancePaymentMethod);
  return `
    ${field(copy.proposal.mealAllowanceDaily, numberInput("mealAllowanceDaily", proposal.mealAllowanceDaily, limits, copy.units.euro))}
    ${field(copy.proposal.mealAllowanceMonths, numberInput("mealAllowanceMonths", proposal.mealAllowanceMonths, limits))}
    <div class="field-row">
      ${renderSegmentedControl({
        name: "mealAllowancePaymentMethod",
        legend: copy.proposal.mealAllowancePaymentMethod,
        choices: MEAL_ALLOWANCE_PAYMENT_METHODS.map((method) => [method, copy.mealAllowancePaymentMethod[method]]),
        selectedValue: proposal.mealAllowancePaymentMethod,
      })}
      ${readOnlyField(copy.proposal.mealTaxFreeDailyLimit, formatMessage(copy.proposal.mealTaxFreeDailyLimitValue, { limit: formatMoney(taxFreeDailyLimit) }))}
    </div>
  `;
}

// The withholding table, its dependants and the RNH cap are set per proposal; the Social Security
// rate is statutory and the same for all proposals, so it is stated here for context but cannot be
// edited. Tables defined without dependants keep the dependants field disabled at zero.
function taxRegimeFields(proposal, limits) {
  const copy = getMessages();
  const socialSecurityRate = `<strong>${formatPercent(socialSecurityPt.employeeRate)}</strong>`;
  const acceptsDependents = limits.irsDependents.max > 0;
  return `
    <div class="field-row">
      ${irsTableField(proposal.irsTableId)}
      ${field(copy.proposal.irsDependents, numberInput("irsDependents", proposal.irsDependents, limits, "", !acceptsDependents), "irs-dependents-field")}
    </div>
    <label class="toggle-row toggle-field"><input name="rnhEnabled" type="checkbox"${proposal.rnhEnabled ? " checked" : ""}>${copy.proposal.rnhEnabled}</label>
    ${field(copy.proposal.rnhLimit, percentInput("rnhLimit", proposal.rnhLimit, limits, !proposal.rnhEnabled))}
    <p class="field-note">${formatMessage(copy.proposal.socialSecurityRate, { rate: socialSecurityRate })}</p>
  `;
}

// Offers every table in src/data/irs-pt-brackets.js, with a button beside the list that opens the
// selected table's brackets. The label is linked by id, because wrapping the button in it would
// add the button's name to the list's accessible name.
function irsTableField(selectedTableId) {
  const copy = getMessages();
  const options = irsPt.tables.map((table) => [table.id, irsTableLabel(table)]);
  return `
    <div class="labelled-control irs-table-field">
      <label for="${IRS_TABLE_SELECT_ID}">${copy.proposal.irsTable}</label>
      <div class="control-with-action">
        ${select("irsTableId", selectedTableId, options, IRS_TABLE_SELECT_ID)}
        <button type="button" class="secondary icon-button" data-action="show-irs-table" aria-haspopup="dialog" aria-label="${copy.proposal.irsTableDetails}" title="${copy.proposal.irsTableDetails}">${INFO_ICON}</button>
      </div>
    </div>
  `;
}

// Renders one additional-income row and its applicable calculation controls.
function renderIncomeItem(item, itemTotals) {
  const copy = getMessages();
  return `
    <fieldset class="entry-row" data-kind="income" data-id="${escapeHtml(item.id)}">
      <legend>${copy.income.legend}</legend>
      <div class="entry-main-grid">
        ${field(copy.income.type, select("type", item.type, INCOME_TYPES.map((type) => [type, copy.incomeTypes[type]])))}
        ${field(copy.income.label, `<input name="label" type="text" placeholder="${copy.income.labelPlaceholder}" value="${escapeHtml(item.label)}">`)}
        ${field(copy.income.calculation, select("calculationMode", item.calculationMode, [["fixed", copy.calculationModes.fixed], ["baseSalaryPercentage", copy.calculationModes.baseSalaryPercentage], ["monthlyBaseSalaryPercentage", copy.calculationModes.monthlyBaseSalaryPercentage], ["familyMember", copy.calculationModes.familyMember]]))}
        ${incomeCalculationFields(item)}
        ${field(copy.income.payments, numberInput("payments", item.payments, INCOME_ITEM_LIMITS))}
      </div>
      <div class="entry-options">
        <label class="toggle-row"><input name="subjectToIrs" type="checkbox"${item.subjectToIrs ? " checked" : ""}>${copy.income.irs}</label>
        <label class="toggle-row"><input name="subjectToSs" type="checkbox"${item.subjectToSs ? " checked" : ""}>${copy.income.ss}</label>
        ${itemTotal(copy.income.annualTotal, item.id, itemTotals)}
        <button type="button" class="text-button danger" data-action="remove-income">${copy.income.remove}</button>
      </div>
    </fieldset>
  `;
}

// Shows only the fields needed by the selected income calculation mode.
function incomeCalculationFields(item) {
  const copy = getMessages();
  if (item.calculationMode === "baseSalaryPercentage") {
    return field(copy.income.annualRate, numberInput("amount", item.amount, INCOME_ITEM_LIMITS, copy.units.percent));
  }
  if (item.calculationMode === "monthlyBaseSalaryPercentage") {
    return field(copy.income.monthlyRate, numberInput("amount", item.amount, INCOME_ITEM_LIMITS, copy.units.percent));
  }
  if (item.calculationMode === "familyMember") {
    return `${field(copy.income.memberAmount, numberInput("amount", item.amount, INCOME_ITEM_LIMITS, copy.units.euro))}${field(copy.income.familyMembers, numberInput("familyMembers", item.familyMembers, INCOME_ITEM_LIMITS))}`;
  }
  return field(copy.income.amount, numberInput("amount", item.amount, INCOME_ITEM_LIMITS, copy.units.euro));
}

// Renders one deduction row, including the extra fields required for family insurance.
function renderDeductionItem(item, itemTotals) {
  const copy = getMessages();
  const isFamily = item.calculationMode === "healthInsuranceFamily";
  const amountField = item.calculationMode === "baseSalaryPercentage"
    ? field(copy.deduction.rate, numberInput("amount", item.amount, DEDUCTION_ITEM_LIMITS, copy.units.percent))
    : field(copy.deduction.amount, numberInput("amount", item.amount, DEDUCTION_ITEM_LIMITS, copy.units.euro));
  const calculationFields = isFamily
    ? `${field(copy.deduction.memberAmount, numberInput("amount", item.amount, DEDUCTION_ITEM_LIMITS, copy.units.euro))}${field(copy.deduction.dependentAmount, numberInput("dependentAmount", item.dependentAmount, DEDUCTION_ITEM_LIMITS, copy.units.euro))}${field(copy.deduction.dependents, numberInput("dependents", item.dependents, DEDUCTION_ITEM_LIMITS))}`
    : amountField;

  return `
    <fieldset class="entry-row" data-kind="deduction" data-id="${escapeHtml(item.id)}">
      <legend>${copy.deduction.legend}</legend>
      <div class="entry-main-grid">
        ${field(copy.deduction.label, `<input name="label" type="text" placeholder="${copy.deduction.labelPlaceholder}" value="${escapeHtml(item.label)}">`)}
        ${field(copy.deduction.calculation, select("calculationMode", item.calculationMode, [["fixed", copy.calculationModes.fixed], ["baseSalaryPercentage", copy.calculationModes.baseSalaryPercentage], ["healthInsuranceFamily", copy.calculationModes.healthInsuranceFamily]]))}
        ${calculationFields}
        ${field(copy.deduction.payments, numberInput("payments", item.payments, DEDUCTION_ITEM_LIMITS))}
      </div>
      <div class="entry-options">
        ${itemTotal(copy.deduction.annualTotal, item.id, itemTotals)}
        <button type="button" class="text-button danger" data-action="remove-deduction">${copy.deduction.remove}</button>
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

// Builds a select control while retaining the currently selected value. Values and labels are
// escaped because some options, such as the withholding tables, come from data files.
function select(name, currentValue, options, id = "") {
  const optionMarkup = options
    .map(([value, label]) => `<option value="${escapeHtml(value)}"${value === currentValue ? " selected" : ""}>${escapeHtml(label)}</option>`)
    .join("");
  return `<select${id ? ` id="${id}"` : ""} name="${name}">${optionMarkup}</select>`;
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
