import { getMessages } from "../i18n/language.js";

// Number of proposal colour tones defined in styles.css (.tone-0 to .tone-5).
const TONE_COUNT = 6;

/**
 * Returns the text that identifies a proposal in the interface, so a proposal whose name was
 * cleared is still recognisable in tabs, cards and tables.
 *
 * @param {string} name - The proposal's own name.
 * @returns {string} Unescaped display text.
 */
export function proposalTitle(name) {
  return typeof name === "string" && name.trim() !== "" ? name : getMessages().proposal.unnamed;
}

/**
 * Renders the decorative colour marker of the proposal at a display position. Every region uses
 * the display position, so a proposal has the same colour in its tab, summary card and table.
 *
 * @param {number} index - Zero-based position of the proposal in display order.
 * @returns {string} Marker markup, hidden from assistive technology.
 */
export function proposalMarker(index) {
  return `<span class="proposal-dot tone-${index % TONE_COUNT}" aria-hidden="true"></span>`;
}
