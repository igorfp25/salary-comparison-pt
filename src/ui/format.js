import { roundCurrency } from "../calculator.js";
import { getMessages } from "../i18n/language.js";

// Creating a formatter is much slower than using one, and every result is formatted again on each
// keystroke, so each formatter is created once per locale and options, then reused.
const numberFormats = new Map();

/**
 * Formats a euro amount, rounded to cents, in the active locale.
 *
 * @param {number} value - Amount in euros.
 * @returns {string} The formatted currency text.
 */
export function formatMoney(value) {
  return numberFormat({ style: "currency", currency: "EUR", maximumFractionDigits: 2 }).format(roundCurrency(value));
}

/**
 * Formats a fraction (0.2 = 20%) as a percentage in the active locale.
 *
 * @param {number} value - The fraction to format.
 * @param {number} [fractionDigits] - Exact number of decimals, as in published tables ("12,50%");
 *   without it, up to two decimals are shown and trailing zeros are dropped.
 * @returns {string} The formatted percentage text.
 */
export function formatPercent(value, fractionDigits) {
  return numberFormat({ style: "percent", ...decimalPlaces(fractionDigits) }).format(value);
}

/**
 * Formats a plain number in the active locale.
 *
 * @param {number} value - The number to format.
 * @param {number} [fractionDigits] - Exact number of decimals, as in published tables ("2,60");
 *   without it, up to two decimals are shown and trailing zeros are dropped.
 * @returns {string} The formatted number text.
 */
export function formatNumber(value, fractionDigits) {
  return numberFormat(decimalPlaces(fractionDigits)).format(value);
}

/**
 * Formats a calendar date in the active locale's long style, such as "1 de janeiro de 2026".
 *
 * @param {string} isoDate - A date in YYYY-MM-DD form.
 * @returns {string} The formatted date text.
 */
export function formatDate(isoDate) {
  // Dates in the data are calendar days (YYYY-MM-DD). Formatting them in UTC keeps the day
  // unchanged in every time zone.
  const longDate = new Intl.DateTimeFormat(getMessages().locale, { dateStyle: "long", timeZone: "UTC" });
  return longDate.format(new Date(`${isoDate}T00:00:00Z`));
}

function numberFormat(options) {
  const { locale } = getMessages();
  const key = JSON.stringify([locale, options]);
  if (!numberFormats.has(key)) numberFormats.set(key, new Intl.NumberFormat(locale, options));
  return numberFormats.get(key);
}

function decimalPlaces(fractionDigits) {
  return { minimumFractionDigits: fractionDigits ?? 0, maximumFractionDigits: fractionDigits ?? 2 };
}
