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

const number = new Intl.NumberFormat(pt.locale, {
  maximumFractionDigits: 2,
});

// Published tables print every rate and factor with a fixed number of decimals; these formatters
// are created on first use for each precision.
const fixedPercents = new Map();
const fixedNumbers = new Map();

// Dates in the data are calendar days (YYYY-MM-DD). Formatting them in UTC keeps the day unchanged
// in every time zone.
const longDate = new Intl.DateTimeFormat(pt.locale, { dateStyle: "long", timeZone: "UTC" });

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
 * @param {number} [fractionDigits] - Exact number of decimals, as in published tables ("12,50%");
 *   without it, up to two decimals are shown and trailing zeros are dropped.
 * @returns {string} The formatted percentage text.
 */
export function formatPercent(value, fractionDigits) {
  if (fractionDigits === undefined) return percent.format(value);
  return fixedFormat(fixedPercents, fractionDigits, { style: "percent" }).format(value);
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
  if (fractionDigits === undefined) return number.format(value);
  return fixedFormat(fixedNumbers, fractionDigits, {}).format(value);
}

/**
 * Formats a calendar date in the active locale's long style, such as "1 de janeiro de 2026".
 *
 * @param {string} isoDate - A date in YYYY-MM-DD form.
 * @returns {string} The formatted date text.
 */
export function formatDate(isoDate) {
  return longDate.format(new Date(`${isoDate}T00:00:00Z`));
}

function fixedFormat(cache, fractionDigits, options) {
  if (!cache.has(fractionDigits)) {
    cache.set(fractionDigits, new Intl.NumberFormat(pt.locale, {
      ...options,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }));
  }
  return cache.get(fractionDigits);
}
