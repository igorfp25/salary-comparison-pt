import { formatMessage } from "../i18n/format-message.js";
import { pt } from "../i18n/pt.js";

/**
 * Returns the name of a withholding table as users see it everywhere: its number followed by its
 * official description, such as "Tabela III - Casado, único titular".
 *
 * @param {{ id: string, description: string }} table - A withholding table.
 * @returns {string} Unescaped label text.
 */
export function irsTableLabel(table) {
  return formatMessage(pt.irsTable.option, { id: table.id, description: table.description });
}

/**
 * Describes a number of dependants in words, such as "1 dependente" or "2 dependentes".
 *
 * @param {number} count - The number of dependants.
 * @returns {string} Unescaped text.
 */
export function dependentsText(count) {
  return formatMessage(count === 1 ? pt.irsTable.dependents.one : pt.irsTable.dependents.other, { count });
}
