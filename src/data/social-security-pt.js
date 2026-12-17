/**
 * Employee Social Security contribution for workers employed by others (trabalhadores por conta de outrem).
 *
 * The employee share of the general contribution rate has been 11% for many years. Review it
 * together with the other statutory tables at the start of each fiscal year.
 */
export const socialSecurityPt = Object.freeze({
  year: 2026,
  // Fraction of each Social Security-liable payment withheld from the employee.
  employeeRate: 0.11,
  legalSource: "Código Contributivo (Lei n.º 110/2009), art. 53.º",
});
