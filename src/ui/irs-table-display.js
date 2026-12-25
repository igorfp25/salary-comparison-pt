import { formatMessage } from "../i18n/format-message.js";
import { getMessages } from "../i18n/language.js";

/**
 * Returns the name of a withholding table as users see it everywhere: its number followed by its
 * official description, such as "Tabela III - Casado, único titular".
 *
 * @param {{ id: string, description: string }} table - A withholding table.
 * @returns {string} Unescaped label text.
 */
export function irsTableLabel(table) {
  return formatMessage(getMessages().irsTable.option, { id: table.id, description: translateOfficialText(table.description) });
}

/**
 * Translates text that src/data/irs-pt-brackets.js keeps in Portuguese, word for word as
 * published, such as a table's description. Text that has no translation, for example because a
 * new despacho changed it, is returned as published.
 *
 * @param {string} text - Official text from the withholding-table data.
 * @returns {string} Unescaped text in the active language, or the official text.
 */
export function translateOfficialText(text) {
  return getMessages().irsTable.officialText[text] ?? text;
}

/**
 * Describes a number of dependants in words, such as "1 dependente" or "2 dependentes".
 *
 * @param {number} count - The number of dependants.
 * @returns {string} Unescaped text.
 */
export function dependentsText(count) {
  const { one, other } = getMessages().irsTable.dependents;
  return formatMessage(count === 1 ? one : other, { count });
}
