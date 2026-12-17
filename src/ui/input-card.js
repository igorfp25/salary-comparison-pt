import { DEDUCTION_ITEM_LIMITS, INCOME_ITEM_LIMITS, PROPOSAL_LIMITS } from "../domain/constraints.js";
import { INCOME_TYPES, MEAL_ALLOWANCE_PAYMENT_METHODS } from "../domain/proposal.js";
import { getMealTaxFreeDailyLimit } from "../data/meal-allowance-pt.js";
import { formatMessage } from "../i18n/format-message.js";
import { pt } from "../i18n/pt.js";
import { formatMoney } from "./format.js";
import { escapeHtml } from "./html.js";

// Creates numeric inputs whose browser hints mirror the domain limits enforced on input and import.
const numberInput = (name, value, limits) => {
  const limit = limits[name];
  return `
  <input name="${name}" type="number" min="${limit.min}" max="${limit.max}" step="${limit.integer ? 1 : 0.01}" value="${value}">
`;
};

const field = (label, input) => `<label>${label}${input}</label>`;

const readOnlyField = (label, value) => field(label, `<output class="read-only-value">${value}</output>`);

/**
 * Renders the editor for one proposal, including its dynamic income and deduction rows.
 *
 * @param {{ innerHTML: string }} form - The proposal form element.
 * @param {object} proposal - The proposal being edited.
 */
export function renderInputCard(form, proposal) {
  // Re-rendering from state keeps the dynamic rows and their values in sync after every change.
  const mealTaxFreeDailyLimit = getMealTaxFreeDailyLimit(proposal.mealAllowancePaymentMethod);
  form.innerHTML = `
    <section class="input-section">
      <div class="section-heading"><h2>${pt.sections.mandatory}</h2><span>${pt.sections.mandatoryScope}</span></div>
      <div class="mandatory-fields">
        ${mandatoryRow(pt.mandatoryGroups.proposal, field(pt.proposal.name, `<input name="name" type="text" autocomplete="off" value="${escapeHtml(proposal.name)}">`))}
        ${mandatoryRow(pt.mandatoryGroups.baseSalary, 
          `${field(pt.proposal.baseSalary, numberInput("baseSalary", proposal.baseSalary, PROPOSAL_LIMITS))}
          ${field(pt.proposal.salaryMonths, numberInput("salaryMonths", proposal.salaryMonths, PROPOSAL_LIMITS))}
        `)}
        ${mandatoryRow(pt.mandatoryGroups.mealAllowance, 
          `${field(pt.proposal.mealAllowanceDaily, numberInput("mealAllowanceDaily", proposal.mealAllowanceDaily, PROPOSAL_LIMITS))}
          ${field(pt.proposal.mealAllowanceMonths, numberInput("mealAllowanceMonths", proposal.mealAllowanceMonths, PROPOSAL_LIMITS))}
          ${field(pt.proposal.mealAllowancePaymentMethod, select("mealAllowancePaymentMethod", proposal.mealAllowancePaymentMethod, MEAL_ALLOWANCE_PAYMENT_METHODS.map((mealAllowancePaymentMethod) => [mealAllowancePaymentMethod, pt.mealAllowancePaymentMethod[mealAllowancePaymentMethod]])))}
          ${readOnlyField(pt.proposal.mealTaxFreeDailyLimit, formatMessage(pt.proposal.mealTaxFreeDailyLimitValue, { limit: formatMoney(mealTaxFreeDailyLimit) }))}
        `)}
      </div>
    </section>
    <section class="input-section">
      <div class="section-heading"><div><h2>${pt.sections.income}</h2><p>${pt.sections.incomeDescription}</p></div></div>
      <div id="income-items" class="item-list">
        ${proposal.incomeItems.map(renderIncomeItem).join("") || emptyState(pt.sections.incomeEmpty)}
      </div>
      <button class="add-row" type="button" data-action="add-income">+ ${pt.income.add}</button>
    </section>
    <section class="input-section">
      <div class="section-heading"><div><h2>${pt.sections.deductions}</h2><p>${pt.deduction.note}</p></div></div>
      <div id="deduction-items" class="item-list">
        ${proposal.deductionItems.map(renderDeductionItem).join("") || emptyState(pt.sections.deductionsEmpty)}
      </div>
      <button class="add-row" type="button" data-action="add-deduction">+ ${pt.deduction.add}</button>
    </section>
  `;
}

// Renders one additional-income row and its applicable calculation controls.
function renderIncomeItem(item) {
  const calculationFields = incomeCalculationFields(item);

  return `
    <fieldset class="entry-row" data-kind="income" data-id="${escapeHtml(item.id)}">
      <legend>${pt.income.legend}</legend>
      <div class="entry-main-grid">
        ${field(pt.income.type, select("type", item.type, INCOME_TYPES.map((type) => [type, pt.incomeTypes[type]])))}
        ${field(pt.income.label, `<input name="label" type="text" placeholder="${pt.income.labelPlaceholder}" value="${escapeHtml(item.label)}">`)}
        ${field(pt.income.calculation, select("calculationMode", item.calculationMode, [["fixed", pt.calculationModes.fixed], ["baseSalaryPercentage", pt.calculationModes.baseSalaryPercentage], ["monthlyBaseSalaryPercentage", pt.calculationModes.monthlyBaseSalaryPercentage], ["familyMember", pt.calculationModes.familyMember]]))}
        ${calculationFields}
        ${field(pt.income.payments, numberInput("payments", item.payments, INCOME_ITEM_LIMITS))}
      </div>
      <div class="entry-options">
        <label class="toggle-row"><input name="subjectToIrs" type="checkbox" ${item.subjectToIrs ? "checked" : ""}>${pt.income.irs}</label>
        <label class="toggle-row"><input name="subjectToSs" type="checkbox" ${item.subjectToSs ? "checked" : ""}>${pt.income.ss}</label>
        <button type="button" class="text-button danger" data-action="remove-income" aria-label="${pt.income.remove}">${pt.income.remove}</button>
      </div>
    </fieldset>
  `;
}

// Shows only the fields needed by the selected income calculation mode.
function incomeCalculationFields(item) {
  if (item.calculationMode === "baseSalaryPercentage") {
    return field(pt.income.annualRate, numberInput("amount", item.amount, INCOME_ITEM_LIMITS));
  }
  if (item.calculationMode === "monthlyBaseSalaryPercentage") {
    return field(pt.income.monthlyRate, numberInput("amount", item.amount, INCOME_ITEM_LIMITS));
  }
  if (item.calculationMode === "familyMember") {
    return `${field(pt.income.memberAmount, numberInput("amount", item.amount, INCOME_ITEM_LIMITS))}${field(pt.income.familyMembers, numberInput("familyMembers", item.familyMembers, INCOME_ITEM_LIMITS))}`;
  }
  return field(pt.income.amount, numberInput("amount", item.amount, INCOME_ITEM_LIMITS));
}

// Renders one deduction row, including the extra fields required for family insurance.
function renderDeductionItem(item) {
  const isFamily = item.calculationMode === "healthInsuranceFamily";
  const amountField = item.calculationMode === "baseSalaryPercentage"
    ? field(pt.deduction.rate, numberInput("amount", item.amount, DEDUCTION_ITEM_LIMITS))
    : field(pt.deduction.amount, numberInput("amount", item.amount, DEDUCTION_ITEM_LIMITS));
  const calculationFields = isFamily
    ? `${field(pt.deduction.memberAmount, numberInput("amount", item.amount, DEDUCTION_ITEM_LIMITS))}${field(pt.deduction.dependentAmount, numberInput("dependentAmount", item.dependentAmount, DEDUCTION_ITEM_LIMITS))}${field(pt.deduction.dependents, numberInput("dependents", item.dependents, DEDUCTION_ITEM_LIMITS))}`
    : amountField;

  return `
    <fieldset class="entry-row" data-kind="deduction" data-id="${escapeHtml(item.id)}">
      <legend>${pt.deduction.legend}</legend>
      <div class="entry-main-grid deduction-grid">
        ${field(pt.deduction.label, `<input name="label" type="text" placeholder="${pt.deduction.labelPlaceholder}" value="${escapeHtml(item.label)}">`)}
        ${field(pt.deduction.calculation, select("calculationMode", item.calculationMode, [["fixed", pt.calculationModes.fixed], ["baseSalaryPercentage", pt.calculationModes.baseSalaryPercentage], ["healthInsuranceFamily", pt.calculationModes.healthInsuranceFamily]]))}
        ${calculationFields}
        ${field(pt.deduction.payments, numberInput("payments", item.payments, DEDUCTION_ITEM_LIMITS))}
      </div>
      <div class="entry-options entry-options-end"><button type="button" class="text-button danger" data-action="remove-deduction" aria-label="${pt.deduction.remove}">${pt.deduction.remove}</button></div>
    </fieldset>
  `;
}

// Builds a select control while retaining the item's currently selected value.
function select(name, currentValue, options) {
  return `<select name="${name}">${options.map(([value, label]) => `<option value="${value}" ${value === currentValue ? "selected" : ""}>${label}</option>`).join("")}</select>`;
}

function mandatoryRow(title, fields) {
  return `<div class="mandatory-row"><h3>${title}</h3><div class="mandatory-row-fields">${fields}</div></div>`;
}

function emptyState(message) {
  return `<p class="empty-state">${message}</p>`;
}
