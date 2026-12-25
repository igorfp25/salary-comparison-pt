import { LINE_KINDS, roundCurrency } from "../calculator.js";
import { findIrsTable } from "../data/irs-pt-brackets.js";
import { formatMessage } from "../i18n/format-message.js";
import { getMessages } from "../i18n/language.js";
import { formatMoney, formatPercent } from "./format.js";
import { escapeHtml } from "./html.js";
import { dependentsText, irsTableLabel } from "./irs-table-display.js";
import { proposalMarker, proposalTitle } from "./proposal-display.js";
import { renderSegmentedControl } from "./segmented-control.js";

// Results use calendar months for averages, independently of the proposal's salary payment count.
const MONTHS_PER_YEAR = 12;

/** Views of the detail tables: every column, annual amounts only, or monthly averages only. */
export const DETAIL_VIEWS = Object.freeze({
  complete: "complete",
  annual: "annual",
  monthly: "monthly",
});

/**
 * Creates the presentation-only preferences of the detail tables: the selected view and the
 * proposals whose lines the user collapsed. They are kept outside the simulation state, so they
 * are never exported, and they survive the frequent result re-renders.
 *
 * @returns {{ view: string, collapsedProposalIds: Set<string> }} The default preferences.
 */
export function createDetailPreferences() {
  return { view: DETAIL_VIEWS.complete, collapsedProposalIds: new Set() };
}

/**
 * Renders the high-level comparison cards for all calculated proposals, followed by short notes
 * explaining what the estimates represent. When proposals are compared, each card shows its rank
 * and how far its annual net is from the best one.
 *
 * @param {{ innerHTML: string }} container - The summary results element.
 * @param {object[]} results - Results from calculateProposal, in display order.
 */
export function renderSummaryResults(container, results) {
  const { summary: copy, notes } = getMessages().results;
  const best = findBestResult(results);
  const isComparison = results.length > 1;

  container.innerHTML = `
    <div class="results-heading">
      <div>
        <h2>${copy.title}</h2>
        <p>${copy.description}</p>
      </div>
      ${isComparison ? bestResultNotice(best, copy) : ""}
    </div>
    <div class="summary-cards">
      ${results.map((result, index) => renderSummaryCard(result, index, isComparison ? standingOf(result, results, best) : null, copy)).join("")}
    </div>
    <ul class="results-notes">
      ${notes.map((note) => `<li>${note}</li>`).join("")}
    </ul>
  `;
}

/**
 * Renders the per-line breakdown of every proposal, one table each. Every table holds both the
 * annual and the average monthly columns; the selected view decides through CSS which of them
 * show, so switching views does not re-render the tables.
 *
 * @param {{ innerHTML: string }} container - The detailed results element.
 * @param {object[]} results - Results from calculateProposal, in display order.
 * @param {{ view: string, collapsedProposalIds: Set<string> }} [preferences] - The selected view
 *   and the proposals whose lines start hidden, so the user's choices survive re-renders.
 */
export function renderDetailedResults(container, results, preferences = createDetailPreferences()) {
  const copy = getMessages().results.details;

  container.innerHTML = `
    <article class="panel details-card" data-detail-view="${escapeHtml(preferences.view)}">
      <header class="details-card-heading">
        <div>
          <h2>${copy.title}</h2>
          <p>${copy.description}</p>
        </div>
        ${renderSegmentedControl({
          name: "detail-view",
          legend: copy.views.label,
          choices: Object.values(DETAIL_VIEWS).map((view) => [view, copy.views[view]]),
          selectedValue: preferences.view,
          hideLegend: true,
        })}
      </header>
      ${results.map((result, index) => renderProposalDetails(result, index, copy, preferences.collapsedProposalIds.has(result.id))).join("")}
    </article>
  `;
}

/**
 * Handles the detail controls through delegated listeners that survive result re-renders: the
 * view switch and each proposal's show/hide toggle. Both update the page in place, so the control
 * keeps the focus, and record the choice in `preferences` for the next render.
 *
 * @param {HTMLElement} container - The detailed results element.
 * @param {{ view: string, collapsedProposalIds: Set<string> }} [preferences] - Updated with the
 *   user's choices; pass the same object to renderDetailedResults.
 */
export function initialiseDetailedResultControls(container, preferences = createDetailPreferences()) {
  container.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action='toggle-details']");
    if (!button) return;

    const isExpanded = button.getAttribute("aria-expanded") === "true";
    button.closest(".proposal-details").querySelector(".detail-lines").hidden = isExpanded;
    button.setAttribute("aria-expanded", String(!isExpanded));
    button.textContent = isExpanded ? button.dataset.showLabel : button.dataset.hideLabel;

    if (isExpanded) preferences.collapsedProposalIds.add(button.dataset.proposalId);
    else preferences.collapsedProposalIds.delete(button.dataset.proposalId);
  });

  container.addEventListener("change", (event) => {
    const input = event.target;
    if (input.name !== "detail-view" || !Object.values(DETAIL_VIEWS).includes(input.value)) return;

    preferences.view = input.value;
    input.closest(".details-card").dataset.detailView = input.value;
  });
}

/**
 * Resolves the display label of a calculation line: the user's own description when given,
 * otherwise the translated name of the income type or line kind.
 *
 * @param {{ kind: string, type?: string, label?: string }} line - A line from calculateProposal.
 * @returns {string} Unescaped label text.
 */
export function lineLabel(line) {
  if (line.label) return line.label;

  const { incomeTypes, results: { lines } } = getMessages();
  if (line.kind === LINE_KINDS.income && incomeTypes[line.type]) return incomeTypes[line.type];
  return lines[line.kind] ?? lines.income;
}

// Places a result in the comparison: whether it is the best, its rank (equal nets share a rank)
// and how much annual net it is short of the best result.
function standingOf(result, results, best) {
  return {
    isBest: result.id === best.id,
    rank: 1 + results.filter((other) => other.annualNet > result.annualNet).length,
    gap: roundCurrency(best.annualNet - result.annualNet),
  };
}

// The standing is null when there is only one proposal, so nothing is compared.
function renderSummaryCard(result, index, standing, copy) {
  const badges = [
    irsTableBadge(result, copy),
    result.rnhEnabled ? rnhBadge(result.rnhLimit, copy) : "",
    standing ? standingBadge(standing, copy) : "",
  ].join("");

  return `
    <article class="summary-card${standing?.isBest ? " is-best" : ""}">
      <header class="summary-card-heading">
        <h3>${proposalMarker(index)}<span>${escapeHtml(proposalTitle(result.name))}</span></h3>
        ${badges ? `<div class="summary-card-badges">${badges}</div>` : ""}
      </header>
      <div class="key-result">
        <span>${copy.annualNet}</span>
        <strong>${formatMoney(result.annualNet)}</strong>
        ${standing ? `<span class="key-result-delta">${gapText(standing, copy)}</span>` : ""}
      </div>
      <dl class="summary-metrics">
        ${summaryMetric(copy.annualGross, formatMoney(result.annualGross))}
        ${summaryMetric(copy.averageMonthlyNet, formatMoney(result.averageMonthlyNet))}
        ${summaryMetric(copy.irsRate, formatPercent(result.irsRate))}
      </dl>
    </article>
  `;
}

function standingBadge({ isBest, rank }, copy) {
  if (isBest) return `<span class="result-badge is-best">${copy.bestBadge}</span>`;
  return `<span class="result-badge is-rank"><span class="visually-hidden">${copy.rankLabel} </span>${formatMessage(copy.rank, { rank })}</span>`;
}

// A copy of the best proposal ties with it: saying so reads better than a gap of zero.
function gapText({ isBest, gap }, copy) {
  if (isBest) return "";
  return gap > 0 ? formatMessage(copy.deltaToBest, { amount: formatMoney(gap) }) : copy.tieWithBest;
}

// Names, as briefly as possible, the withholding table and dependants behind the card's IRS rate,
// since proposals may use different ones; the title holds the table's full description.
function irsTableBadge({ irsTableId, irsDependents }, copy) {
  const table = findIrsTable(irsTableId);
  if (!table) return "";

  const hasDependents = irsDependents > 0;
  const text = formatMessage(hasDependents ? copy.irsTableBadgeWithDependents : copy.irsTableBadge, { id: table.id, count: irsDependents });
  const title = hasDependents
    ? formatMessage(copy.irsTableBadgeTitleWithDependents, { table: irsTableLabel(table), dependents: dependentsText(irsDependents) })
    : irsTableLabel(table);
  return `<span class="result-badge is-irs-table" title="${escapeHtml(title)}">${escapeHtml(text)}</span>`;
}

function rnhBadge(limit, copy) {
  const values = { limit: formatPercent(limit) };
  return `<span class="result-badge is-rnh" title="${escapeHtml(formatMessage(copy.rnhBadgeTitle, values))}">${formatMessage(copy.rnhBadge, values)}</span>`;
}

function bestResultNotice(best, copy) {
  return `
    <p class="best-result-notice">
      <span>${copy.best}</span>
      <strong>${escapeHtml(proposalTitle(best.name))} · ${formatMoney(best.annualNet)}</strong>
    </p>
  `;
}

function renderProposalDetails(result, index, copy, isCollapsed) {
  const id = escapeHtml(result.id);
  const title = escapeHtml(proposalTitle(result.name));
  const totals = { gross: result.annualGross, discounts: totalDiscountsFor(result), net: result.annualNet };
  // The monthly net total is the calculator's own average, so it matches the summary card.
  const monthlyTotals = { ...monthlyAverages(totals), net: result.averageMonthlyNet };

  return `
    <div class="proposal-details">
      <div class="proposal-details-heading">
        <h3>${proposalMarker(index)}<span>${title}</span></h3>
        <button type="button" class="secondary details-toggle" data-action="toggle-details" data-proposal-id="${id}" data-show-label="${copy.showLines}" data-hide-label="${copy.hideLines}" aria-controls="detail-lines-${id}" aria-expanded="${!isCollapsed}">${isCollapsed ? copy.showLines : copy.hideLines}</button>
      </div>
      <div class="table-wrap">
        <table class="details-table">
          <caption class="visually-hidden">${formatMessage(copy.caption, { name: title })}</caption>
          ${renderDetailsHeader(copy)}
          <tbody id="detail-lines-${id}" class="detail-lines"${isCollapsed ? " hidden" : ""}>
            ${result.lines.filter(hasNonZeroAmounts).map(renderDetailLine).join("")}
          </tbody>
          <tfoot>
            ${amountRow(copy.total, totals, monthlyTotals)}
          </tfoot>
        </table>
      </div>
    </div>
  `;
}

// Two header rows group the measures by period, so the complete view reads as
// "Anual: Bruto, Descontos, Líquido" followed by "Média mensal: Bruto, Descontos, Líquido".
function renderDetailsHeader(copy) {
  const measures = [copy.gross, copy.discounts, copy.net];
  const measureHeaders = (period) => measures
    .map((measure, column) => `<th scope="col" class="${periodClass(period, column)}">${measure}</th>`)
    .join("");

  return `
    <thead>
      <tr>
        <th scope="col" rowspan="2" class="details-item-header">${copy.item}</th>
        <th scope="col" colspan="3" class="period-group period-annual period-start">${copy.annualGroup}</th>
        <th scope="col" colspan="3" class="period-group period-monthly period-start">${copy.monthlyGroup}</th>
      </tr>
      <tr>${measureHeaders("annual")}${measureHeaders("monthly")}</tr>
    </thead>
  `;
}

function renderDetailLine(line) {
  const amounts = { gross: line.annualGross, discounts: discountsFor(line), net: line.annualNet };
  return amountRow(escapeHtml(lineLabel(line)), amounts, monthlyAverages(amounts));
}

function amountRow(label, annual, monthly) {
  const cells = (period, amounts) => [amounts.gross, amounts.discounts, amounts.net]
    .map((amount, column) => `<td class="${periodClass(period, column)}">${formatMoney(amount)}</td>`)
    .join("");
  return `<tr><th scope="row">${label}</th>${cells("annual", annual)}${cells("monthly", monthly)}</tr>`;
}

// Each cell carries its period, so CSS can show one period at a time. The first column of a period
// also draws the separator between the two groups.
function periodClass(period, column) {
  return `period-${period}${column === 0 ? " period-start" : ""}`;
}

function monthlyAverages({ gross, discounts, net }) {
  return { gross: gross / MONTHS_PER_YEAR, discounts: discounts / MONTHS_PER_YEAR, net: net / MONTHS_PER_YEAR };
}

// Omits calculation lines that would display zero across every monetary column.
function hasNonZeroAmounts(line) {
  return line.annualGross !== 0 || line.annualNet !== 0;
}

function summaryMetric(label, value) {
  return `<div><dt>${label}</dt><dd>${value}</dd></div>`;
}

function findBestResult(results) {
  return [...results].sort((first, second) => second.annualNet - first.annualNet)[0];
}

function totalDiscountsFor(result) {
  return roundCurrency(result.annualGross - result.annualNet);
}

function discountsFor(line) {
  return roundCurrency(line.annualGross - line.annualNet);
}
