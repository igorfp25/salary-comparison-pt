import { getMessages, LANGUAGES } from "../i18n/language.js";

/**
 * Renders the options of the language selector, with the active language selected. Each language is
 * listed by its abbreviation, such as "PT", which keeps the selector small; a tooltip gives its name.
 *
 * @param {{ innerHTML: string }} select - The language selector.
 */
export function renderLanguageOptions(select) {
  const activeCode = getMessages().language.code;
  select.innerHTML = LANGUAGES
    .map(({ language: { code, name } }) => `<option value="${code}" lang="${code}" title="${name}"${code === activeCode ? " selected" : ""}>${code.toUpperCase()}</option>`)
    .join("");
}
