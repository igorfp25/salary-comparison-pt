import { formatMessage } from "../i18n/format-message.js";
import { getMessages } from "../i18n/language.js";
import { formatMoney } from "./format.js";
import { escapeHtml } from "./html.js";
import { proposalMarker, proposalTitle } from "./proposal-display.js";

/**
 * Renders one tab per proposal, with its name and annual net, and marks the proposal being edited.
 *
 * The tabs are native radio buttons styled as tabs: they form one keyboard stop, arrow keys move
 * the selection, and the selected proposal is announced without extra scripting. Identifiers and
 * names are escaped, because imported files can supply either of them.
 *
 * @param {{ innerHTML: string }} container - The tab group element.
 * @param {Array<{ id: string, name: string, annualNet: number }>} results - Results from
 *   calculateProposal, in display order.
 * @param {string} selectedProposalId - ID of the proposal being edited.
 */
export function renderProposalTabs(container, results, selectedProposalId) {
  container.innerHTML = results
    .map((result, index) => renderTab(result, index, result.id === selectedProposalId))
    .join("");
}

function renderTab(result, index, isSelected) {
  const id = escapeHtml(result.id);
  const net = formatMessage(getMessages().proposalTabs.net, { amount: formatMoney(result.annualNet) });

  return `
    <input class="proposal-tab-input" type="radio" name="selected-proposal" id="proposal-tab-${id}" value="${id}"${isSelected ? " checked" : ""}>
    <label class="proposal-tab" for="proposal-tab-${id}">
      <span class="proposal-tab-name">${proposalMarker(index)}<span>${escapeHtml(proposalTitle(result.name))}</span></span>
      <span class="proposal-tab-net">${net}</span>
    </label>
  `;
}
