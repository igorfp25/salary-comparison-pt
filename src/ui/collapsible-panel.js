/**
 * Keeps a UI panel and its toggle button in a consistent, accessible expanded state.
 *
 * The button holds one label element per state and only the current one shows, so this module never
 * writes text and the labels can be translated at any time.
 *
 * @param {object} options
 * @param {HTMLElement} options.panel - The panel that receives the `is-collapsed` class.
 * @param {HTMLElement} options.content - The content hidden while collapsed.
 * @param {HTMLElement} options.toggle - The button controlling the panel.
 * @param {HTMLElement} options.expandedLabel - The button's label while expanded.
 * @param {HTMLElement} options.collapsedLabel - The button's label while collapsed.
 */
export function initialiseCollapsiblePanel({ panel, content, toggle, expandedLabel, collapsedLabel }) {
  function update(expanded) {
    panel.classList.toggle("is-collapsed", !expanded);
    content.hidden = !expanded;
    toggle.setAttribute("aria-expanded", String(expanded));
    expandedLabel.hidden = !expanded;
    collapsedLabel.hidden = expanded;
  }

  // The panel starts expanded so all existing form fields remain immediately available.
  update(true);
  toggle.addEventListener("click", () => update(toggle.getAttribute("aria-expanded") !== "true"));
}
