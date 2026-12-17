import { roundCurrency } from "../calculator.js";
import { pt } from "../i18n/pt.js";

// One set of locale-aware formatters for every UI module, created once and reused.
const money = new Intl.NumberFormat(pt.locale, {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 2,
});

const percent = new Intl.NumberFormat(pt.locale, {
  style: "percent",
  maximumFractionDigits: 2,
});

/**
 * Formats a euro amount, rounded to cents, in the active locale.
 *
 * @param {number} value - Amount in euros.
 * @returns {string} The formatted currency text.
 */
export function formatMoney(value) {
  return money.format(roundCurrency(value));
}

/**
 * Formats a fraction (0.2 = 20%) as a percentage in the active locale.
 *
 * @param {number} value - The fraction to format.
 * @returns {string} The formatted percentage text.
 */
export function formatPercent(value) {
  return percent.format(value);
}
