import { escapeHtml } from "./html.js";

/**
 * Renders a single-choice segmented control. Each segment is a native radio button, so the group
 * is one keyboard stop, arrow keys change the choice, and assistive technology announces it as a
 * group of options without extra scripting.
 *
 * @param {object} options
 * @param {string} options.name - Name shared by the radio buttons.
 * @param {string} options.legend - Accessible name of the group.
 * @param {Array<[string, string]>} options.choices - `[value, label]` pairs in display order.
 * @param {string} options.selectedValue - Value of the selected choice.
 * @param {boolean} [options.hideLegend] - Keeps the legend for assistive technology only, when
 *   the surrounding layout already makes the choice clear.
 * @returns {string} Fieldset markup.
 */
export function renderSegmentedControl({ name, legend, choices, selectedValue, hideLegend = false }) {
  const segments = choices.map(([value, label]) => `
    <label class="segmented-option">
      <input type="radio" name="${escapeHtml(name)}" value="${escapeHtml(value)}"${value === selectedValue ? " checked" : ""}>
      <span>${escapeHtml(label)}</span>
    </label>
  `).join("");

  return `
    <fieldset class="segmented-field">
      <legend${hideLegend ? ' class="visually-hidden"' : ""}>${escapeHtml(legend)}</legend>
      <div class="segmented">${segments}</div>
    </fieldset>
  `;
}
