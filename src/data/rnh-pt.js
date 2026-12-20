/**
 * Non-habitual resident (RNH) regime: qualifying employment income is taxed at a special 20% IRS rate.
 *
 * The regime is closed to new applicants, so it is off by default. The app models it as a cap on
 * the estimated IRS rate that each proposal can enable and adjust, so offers with and without the
 * regime can be compared side by side.
 */
export const rnhPt = Object.freeze({
  // Default cap, as a fraction, applied to the IRS rate of proposals that enable the regime.
  irsRateLimit: 0.2,
});
