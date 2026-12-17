/**
 * Constants related to "Subsídio de alimentação" (meal allowance) in Portugal.
 *
 * IMPORTANT: These values are set annually/periodically by government portaria
 * and can change. Review and update at the start of each fiscal year (or when
 * a new portaria is published) - typically announced Dec/Jan.
 *
 * Last verified: 2026-09-01
 */

export const mealAllowance = Object.freeze({
  // Reference year these values apply from.
  year: 2026,
  // Maximum daily amounts exempt from IRS and Social Security, indexed by payment method.
  // The keys match the values exposed by the meal-allowance payment-method selector.
  // Both derive from the Public Administration daily value (EUR 6.15 in 2026).
  taxFreeDailyLimitByPaymentMethod: Object.freeze({
    // Allowance paid in cash or with salary: the Public Administration value.
    cash: 6.15,
    // Allowance paid by meal card, vouchers, or tickets: Public Administration value x 1.70.
    card: 10.46,
  }),
  effectiveFrom: "2026-01-01",
  legalSource: "Portaria n.º 51-B/2026, de 30 de janeiro",
});

/**
 * Resolves the statutory daily exemption limit for a selected payment method.
 *
 * @param {string} paymentMethod - "cash" or "card"; anything else falls back to "card".
 * @returns {number} The tax-free daily limit in euros.
 */
export function getMealTaxFreeDailyLimit(paymentMethod) {
  return mealAllowance.taxFreeDailyLimitByPaymentMethod[paymentMethod]
    ?? mealAllowance.taxFreeDailyLimitByPaymentMethod.card;
}
