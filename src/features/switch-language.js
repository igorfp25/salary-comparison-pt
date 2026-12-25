import { setLanguage } from "../i18n/language.js";
import { renderLanguageOptions } from "../ui/language-select.js";
import { translateDefaultNames } from "./default-names.js";

/**
 * Connects the language selector to the in-memory state and the page. The names the app itself gave
 * to proposals change with the language; see default-names.js.
 *
 * @param {object} options
 * @param {object} options.state - The in-memory application state.
 * @param {HTMLSelectElement} options.select - The language selector.
 * @param {() => void} options.renderPage - Re-renders the whole page, including its static text.
 */
export function initialiseLanguageSwitch({ state, select, renderPage }) {
  renderLanguageOptions(select);
  select.addEventListener("change", () => {
    setLanguage(select.value);
    translateDefaultNames(state.proposals);
    renderPage();
  });
}
