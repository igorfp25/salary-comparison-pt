import { getIrsTable, irsPt } from "../data/irs-pt-brackets.js";
import { getIrsDependentsLimit } from "../domain/constraints.js";
import { formatMessage } from "../i18n/format-message.js";
import { formatDate, formatMoney, formatNumber, formatPercent } from "./format.js";
import { escapeHtml } from "./html.js";
import { irsTableLabel } from "./irs-table-display.js";

// Figures are printed as in the published tables: marginal rates and formula rates with two
// decimals, effective rates with one, and the coefficient and amount inside formulas with two.
const RATE_DECIMALS = 2;
const EFFECTIVE_RATE_DECIMALS = 1;
const FACTOR_DECIMALS = 2;

/**
 * Manages the dialog that shows a proposal's withholding table as the app has it: the year, the
 * source and every bracket. Users can compare it with the official table and notice when the
 * app's tables are out of date.
 *
 * @param {HTMLDialogElement} dialog - The dialog element.
 * @param {object} copy - Localised copy for the table details.
 * @returns {{ open: (proposal: { irsTableId: string, irsDependents: number }) => void }} Opens the
 *   dialog for a proposal. It closes with its own button or the Escape key.
 */
export function createIrsTableDialog(dialog, copy) {
  return {
    open(proposal) {
      dialog.innerHTML = renderIrsTableDetails(getIrsTable(proposal.irsTableId), proposal.irsDependents, copy);
      dialog.showModal();
    },
  };
}

/**
 * Renders the details of a withholding table. When the proposal has enough dependants for the
 * large-family rule, a note explains how it changes the marginal rates shown.
 *
 * @param {object} table - A withholding table from src/data/irs-pt-brackets.js.
 * @param {number} dependents - The proposal's number of dependants.
 * @param {object} copy - Localised copy for the table details.
 * @returns {string} The dialog's form markup.
 */
export function renderIrsTableDetails(table, dependents, copy) {
  // A table defined without dependants has no per-dependant abatement to show.
  const hasDependents = getIrsDependentsLimit(table).max > 0;

  // The dialog is taller than most screens and its only button is at the end, so the heading takes
  // the initial focus; otherwise the dialog would open scrolled to the bottom, past the year and source.
  return `
    <form method="dialog" class="irs-table-details">
      <h2 id="irs-table-dialog-title" tabindex="-1" autofocus>${escapeHtml(irsTableLabel(table))}</h2>
      <dl class="irs-table-meta">
        ${metaItem(copy.year, irsPt.year)}
        ${metaItem(copy.area, irsPt.area)}
        ${metaItem(copy.income, formatMessage(copy.incomeValue, { category: irsPt.category }))}
        ${metaItem(copy.source, irsPt.legalSource)}
        ${metaItem(copy.effectiveFrom, formatDate(irsPt.effectiveFrom))}
      </dl>
      <p class="irs-formula">${hasDependents ? copy.formula : copy.formulaWithoutDependents}</p>
      <div class="table-wrap">
        <table class="irs-brackets-table">
          <caption class="visually-hidden">${formatMessage(copy.caption, { id: escapeHtml(table.id) })}</caption>
          <thead>
            <tr>
              <th scope="col">${copy.columns.remuneration}</th>
              <th scope="col">${copy.columns.marginalRate}</th>
              <th scope="col">${copy.columns.abatement}</th>
              ${hasDependents ? `<th scope="col">${copy.columns.dependentAbatement}</th>` : ""}
              <th scope="col">${copy.columns.effectiveRate}</th>
            </tr>
          </thead>
          <tbody>
            ${table.brackets.map((bracket, index) => bracketRow(bracket, table.brackets[index - 1], hasDependents, copy)).join("")}
          </tbody>
        </table>
      </div>
      <p class="dialog-note">${copy.formulaNote}</p>
      ${largeFamilyNote(dependents, copy)}
      <p class="dialog-note">${copy.notIncluded} ${copy.checkCurrent}</p>
      <div class="dialog-actions"><button type="submit">${copy.close}</button></div>
    </form>
  `;
}

function metaItem(term, value) {
  return `<div><dt>${term}</dt><dd>${escapeHtml(value)}</dd></div>`;
}

// One row of the published table. The open-ended last bracket is labelled by the limit it starts
// above, as in the official table.
function bracketRow(bracket, previousBracket, hasDependents, copy) {
  const remuneration = Number.isFinite(bracket.upperLimit)
    ? formatMessage(copy.upTo, { amount: formatMoney(bracket.upperLimit) })
    : formatMessage(copy.above, { amount: formatMoney(previousBracket?.upperLimit ?? 0) });
  const effectiveRate = bracket.effectiveRateAtLimit === null
    ? copy.notApplicable
    : formatPercent(bracket.effectiveRateAtLimit, EFFECTIVE_RATE_DECIMALS);

  return `
    <tr>
      <th scope="row">${remuneration}</th>
      <td>${formatPercent(bracket.marginalRate, RATE_DECIMALS)}</td>
      <td>${abatementText(bracket.abatements)}</td>
      ${hasDependents ? `<td>${formatMoney(bracket.dependentAbatement ?? 0)}</td>` : ""}
      <td>${effectiveRate}</td>
    </tr>
  `;
}

// Shows a fixed abatement (d = 0) as an amount and a remuneration-dependent one (d = 1) as its
// published formula, such as "12,50% × 2,60 × (1273,85 − R)".
function abatementText({ a, b, c, d }) {
  if (d === 0) return formatMoney(a * b * c);
  return `${formatPercent(a, RATE_DECIMALS)} × ${formatNumber(b, FACTOR_DECIMALS)} × (${formatNumber(c, FACTOR_DECIMALS)} − R)`;
}

// Only shown when the rule applies to the proposal, so the published marginal rates can still be
// compared with the official table as they are.
function largeFamilyNote(dependents, copy) {
  const rule = irsPt.largeFamilyRule;
  if (!(dependents >= rule.minDependents)) return "";

  const note = formatMessage(copy.largeFamilyNote, {
    count: dependents,
    minimum: rule.minDependents,
    reduction: formatNumber(rule.marginalRateReduction * 100),
  });
  return `<p class="dialog-callout">${note}</p>`;
}
