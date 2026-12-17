import { escapeHtml } from "./html.js";

/**
 * Renders one option per proposal and selects the active proposal.
 *
 * Both the option value (the proposal ID) and its label are escaped, because imported
 * files can supply either of them.
 *
 * @param {{ innerHTML: string, value: string }} select - The proposal selector element.
 * @param {Array<{ id: string, name: string }>} proposals - Proposals in display order.
 * @param {string} selectedProposalId - ID of the proposal to select.
 */
export function renderProposalSelect(select, proposals, selectedProposalId) {
  select.innerHTML = proposals
    .map((proposal) => `<option value="${escapeHtml(proposal.id)}">${escapeHtml(proposal.name)}</option>`)
    .join("");
  select.value = selectedProposalId;
}
