import { clampToLimit, getFieldLimit } from "../domain/constraints.js";

/**
 * Marks number inputs (`data-scale="percent"`) that show a fraction stored in the model, such as
 * 0.2, as the percentage users type, such as 20.
 */
export const PERCENT_SCALE = "percent";

/**
 * Converts a stored fraction into the percentage shown in a form input, rounded to the input's two
 * decimals so floating-point noise such as 20.000000000000004 never shows.
 *
 * @param {number} fraction - The stored value (0.2 = 20%).
 * @returns {number} The percentage to display.
 */
export function fractionToPercent(fraction) {
  return Math.round(fraction * 10000) / 100;
}

/**
 * Converts a percentage typed in a form input into the fraction the model stores. The fraction is
 * rounded to the input's precision, so the stored value is exactly the one the input shows.
 *
 * @param {string | number} percent - The typed percentage; invalid input becomes NaN.
 * @returns {number} The fraction, or NaN.
 */
export function percentToFraction(percent) {
  const parsed = typeof percent === "string" && percent.trim() === "" ? Number.NaN : Number(percent);
  return Math.round(parsed * 100) / 10000;
}

/**
 * Reads the value a proposal-editor control holds, in the model's units. Numbers are clamped to
 * the shared domain limits, so every value in state is calculable and can be exported and
 * imported again.
 *
 * @param {HTMLInputElement | HTMLSelectElement} control - A named editor control.
 * @param {object} [proposal] - The proposal being edited, for limits that depend on its other
 *   settings, such as the number of dependants its withholding table accepts.
 * @returns {string | number | boolean} The value to store.
 */
export function readControlValue(control, proposal) {
  if (control.type === "checkbox") return control.checked;
  if (control.type !== "number") return control.value;

  const kind = control.closest("[data-kind]")?.dataset.kind ?? "proposal";
  const limit = getFieldLimit(kind, control.getAttribute("name"), proposal);
  const value = control.dataset.scale === PERCENT_SCALE ? percentToFraction(control.value) : control.value;
  return limit ? clampToLimit(value, limit) : Number(value);
}

/**
 * Formats a stored number for display in a number control, in the control's own units.
 *
 * @param {HTMLInputElement} control - The number control.
 * @param {number} value - The stored value.
 * @returns {number} The value to show.
 */
export function controlDisplayValue(control, value) {
  return control.dataset.scale === PERCENT_SCALE ? fractionToPercent(value) : value;
}
