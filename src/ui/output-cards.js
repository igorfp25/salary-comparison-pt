import { LINE_KINDS, roundCurrency } from "../calculator.js";
import { pt } from "../i18n/pt.js";
import { formatMoney, formatPercent } from "./format.js";
import { escapeHtml } from "./html.js";

// Results use calendar months for averages, independently of the proposal's salary payment count.
const MONTHS_PER_YEAR = 12;

/**
 * Renders the high-level comparison cards for all calculated proposals, followed by short notes
 * explaining what the estimates represent.
 *
 * @param {{ innerHTML: string }} container - The summary results element.
 * @param {object[]} results - Results from calculateProposal, in display order.
 */
export function renderSummaryResults(container, results) {
  const copy = pt.results.summary;
  const best = findBestResult(results);

  container.innerHTML = `
    <div class="results-heading">
      <div>
        <h2>${copy.title}</h2>
        <p>${copy.description}</p>
      </div>
      ${results.length > 1 ? bestResultNotice(best, copy) : ""}
    </div>
    <div class="summary-cards">
      ${results.map((result) => renderSummaryCard(result, best, copy, results.length)).join("")}
    </div>
    <ul class="results-notes">
      ${pt.results.notes.map((note) => `<li>${note}</li>`).join("")}
    </ul>
  `;
}

/**
 * Renders the per-line annual and monthly calculation breakdown.
 *
 * @param {{ innerHTML: string }} container - The detailed results element.
 * @param {object[]} results - Results from calculateProposal, in display order.
 * @param {Set<string>} [collapsedProposalIds] - Proposals whose lines start hidden, so a collapse
 *   chosen by the user survives re-renders.
 */
export function renderDetailedResults(container, results, collapsedProposalIds = new Set()) {
  const copy = pt.results.details;

  container.innerHTML = `
    <article class="panel details-card">
      <header class="details-card-heading">
        <div>
          <h2>${copy.title}</h2>
          <p>${copy.description}</p>
        </div>
      </header>
      <div class="table-wrap">
        <table class="details-table">
          <caption>${copy.caption}</caption>
          <thead>
            <tr>
              <th scope="col">${copy.item}</th>
              <th scope="col">${copy.averageMonthlyGross}</th>
              <th scope="col">${copy.annualGross}</th>
              <th scope="col">${copy.averageMonthlyDiscounts}</th>
              <th scope="col">${copy.annualDiscounts}</th>
              <th scope="col">${copy.averageMonthlyNet}</th>
              <th scope="col">${copy.annualNet}</th>
            </tr>
          </thead>
          ${results.map((result) => renderProposalDetails(result, copy, collapsedProposalIds.has(result.id))).join("")}
        </table>
      </div>
    </article>
  `;
}

/**
 * Handles detail toggles through one delegated listener that survives result re-renders.
 *
 * @param {HTMLElement} container - The detailed results element.
 * @param {Set<string>} [collapsedProposalIds] - Updated with the proposals the user collapses;
 *   pass the same set to renderDetailedResults.
 */
export function initialiseDetailedResultToggles(container, collapsedProposalIds = new Set()) {
  container.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action='toggle-details']");
    if (!button) return;

    const proposalDetails = button.closest(".proposal-details");
    const isExpanded = button.getAttribute("aria-expanded") === "true";
    proposalDetails.querySelectorAll(".detail-line").forEach((line) => {
      line.hidden = isExpanded;
    });
    button.setAttribute("aria-expanded", String(!isExpanded));
    button.textContent = isExpanded ? button.dataset.showLabel : button.dataset.hideLabel;

    if (isExpanded) collapsedProposalIds.add(button.dataset.proposalId);
    else collapsedProposalIds.delete(button.dataset.proposalId);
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
  if (line.kind === LINE_KINDS.income && pt.incomeTypes[line.type]) return pt.incomeTypes[line.type];
  return pt.results.lines[line.kind] ?? pt.results.lines.income;
}

// Highlights the best annual-net result only when there is more than one proposal to compare.
function renderSummaryCard(result, best, copy, proposalCount) {
  const isBest = proposalCount > 1 && result.id === best.id;

  return `
    <article class="summary-card ${isBest ? "is-best" : ""}">
      <header class="summary-card-heading">
        <h3>${escapeHtml(result.name)}</h3>
        ${isBest ? `<span class="result-badge">${copy.bestBadge}</span>` : ""}
      </header>
      <div class="key-result">
        <span>${copy.annualNet}</span>
        <strong>${formatMoney(result.annualNet)}</strong>
      </div>
      <dl class="summary-metrics">
        ${summaryMetric(copy.annualGross, formatMoney(result.annualGross))}
        ${summaryMetric(copy.averageMonthlyNet, formatMoney(result.averageMonthlyNet))}
        ${summaryMetric(copy.irsRate, formatPercent(result.irsRate))}
      </dl>
    </article>
  `;
}

function bestResultNotice(best, copy) {
  return `
    <p class="best-result-notice">
      <span>${copy.best}</span>
      <strong>${escapeHtml(best.name)} · ${formatMoney(best.annualNet)}</strong>
    </p>
  `;
}

function renderProposalDetails(result, copy, isCollapsed) {
  const toggleLabel = isCollapsed ? copy.showLines : copy.hideLines;
  return `
    <tbody class="proposal-details">
      <tr class="proposal-group-row">
        <th colspan="7" scope="rowgroup">
          <div class="proposal-group-heading">
            <div><span>${copy.proposal}</span>${escapeHtml(result.name)}</div>
            <button type="button" class="details-toggle" data-action="toggle-details" data-proposal-id="${escapeHtml(result.id)}" data-show-label="${copy.showLines}" data-hide-label="${copy.hideLines}" aria-expanded="${!isCollapsed}">${toggleLabel}</button>
          </div>
        </th>
      </tr>
      ${result.lines.filter(hasNonZeroAmounts).map((line) => renderDetailLine(line, isCollapsed)).join("")}
      ${renderTotalRow(result, copy)}
    </tbody>
  `;
}

function renderDetailLine(line, isHidden) {
  const annualDiscounts = discountsFor(line);
  return `
    <tr class="detail-line"${isHidden ? " hidden" : ""}>
      <th scope="row">${escapeHtml(lineLabel(line))}</th>
      <td>${formatMoney(line.annualGross / MONTHS_PER_YEAR)}</td>
      <td>${formatMoney(line.annualGross)}</td>
      <td>${formatMoney(annualDiscounts / MONTHS_PER_YEAR)}</td>
      <td>${formatMoney(annualDiscounts)}</td>
      <td>${formatMoney(line.annualNet / MONTHS_PER_YEAR)}</td>
      <td>${formatMoney(line.annualNet)}</td>
    </tr>
  `;
}

// Omits calculation lines that would display zero across every monetary column.
function hasNonZeroAmounts(line) {
  return line.annualGross !== 0 || line.annualNet !== 0;
}

function renderTotalRow(result, copy) {
  const annualDiscounts = totalDiscountsFor(result);
  return `
    <tr class="details-total-row">
      <th scope="row">${copy.total}</th>
      <td>${formatMoney(result.annualGross / MONTHS_PER_YEAR)}</td>
      <td>${formatMoney(result.annualGross)}</td>
      <td>${formatMoney(annualDiscounts / MONTHS_PER_YEAR)}</td>
      <td>${formatMoney(annualDiscounts)}</td>
      <td>${formatMoney(result.averageMonthlyNet)}</td>
      <td>${formatMoney(result.annualNet)}</td>
    </tr>
  `;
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
