/**
 * Versioned IRS withholding tables (tabelas de retenção na fonte) for Category A income (trabalho
 * dependente) of residents of mainland Portugal, consumed by the calculation engine. Each table is
 * one household situation; every proposal selects one of them and its number of dependants.
 *
 * Formula (Despacho n.º 233-A/2026, n.º 3), never below zero:
 *   Remuneration x Marginal rate - Abatement - Additional abatement per dependant x number of dependants
 *   (Remuneração x Taxa marginal máxima - Parcela a abater - Parcela adicional a abater por dependente x n.º dependentes)
 *
 * Every bracket mirrors one row of the published table:
 * - `upperLimit`: "Até" value of the monthly remuneration; the open-ended last row ("Superior a")
 *   uses Infinity, because a finite sentinel would leave larger incomes without a rate.
 * - `marginalRate`: "Taxa marginal máxima", as a fraction.
 * - `abatements`: "Parcela a abater", encoded as a x b x (c - d x R) so both the fixed amounts and
 *   the remuneration-dependent formulas of the lower brackets keep their official shape. A fixed
 *   amount is { a: 1, b: 1, c: amount, d: 0 }; a formula such as "12,50 % x 2,60 x (1 273,85 - R)"
 *   is { a: 0.125, b: 2.6, c: 1273.85, d: 1 }.
 * - `dependentAbatement`: "Parcela adicional a abater por dependente". Omitted in tables that have
 *   no such column.
 * - `effectiveRateAtLimit`: "Taxa efetiva mensal de retenção no limite do escalão", as a fraction,
 *   or null for "n.a.". It is informative only and never used in calculations (n.º 4); the tests
 *   recompute it from the other columns, so a transcription error in any of them fails.
 *
 * `minDependents` and `maxDependents` restrict the number of dependants for tables defined "com um
 * ou mais dependentes" or "sem dependentes"; the editor and the import validator enforce them.
 *
 * Updating the tables when a new despacho is published:
 * 1. Update `year`, `legalSource` and `effectiveFrom`.
 * 2. Copy every row of every table, including the effective rate column, and each description word
 *    for word: the Portuguese interface shows descriptions as published.
 * 3. Translate each description that changed in the other languages of src/i18n, where
 *    `irsTable.officialText` lists the translations by official text.
 * 4. Check `largeFamilyRule` and `defaultTableId` against the new despacho.
 * 5. Run `npm test`.
 */
export const irsPt = {
  year: 2026,
  category: "A",
  area: "Continente",
  legalSource: "Despacho n.º 233-A/2026, de 6 de janeiro",
  // Date from which the tables apply to the remuneration paid (n.º 12).
  effectiveFrom: "2026-01-01",
  // New proposals start with the most common household situation.
  defaultTableId: "I",
  // With three or more dependants the marginal rate of every bracket drops by one percentage
  // point, while the abatements stay the same (n.º 5, alínea h)).
  largeFamilyRule: { minDependents: 3, marginalRateReduction: 0.01 },
  tables: [
    {
      id: "I",
      description: "Não casado sem dependentes ou casado dois titulares",
      brackets: [
        { upperLimit: 920, marginalRate: 0, abatements: { a: 0, b: 0, c: 0, d: 0 }, dependentAbatement: 0, effectiveRateAtLimit: 0 },
        { upperLimit: 1042, marginalRate: 0.125, abatements: { a: 0.125, b: 2.6, c: 1273.85, d: 1 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.053 },
        { upperLimit: 1108, marginalRate: 0.157, abatements: { a: 0.157, b: 1.35, c: 1554.83, d: 1 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.072 },
        { upperLimit: 1154, marginalRate: 0.157, abatements: { a: 1, b: 1, c: 94.71, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.075 },
        { upperLimit: 1212, marginalRate: 0.212, abatements: { a: 1, b: 1, c: 158.18, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.081 },
        { upperLimit: 1819, marginalRate: 0.241, abatements: { a: 1, b: 1, c: 193.33, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.135 },
        { upperLimit: 2119, marginalRate: 0.311, abatements: { a: 1, b: 1, c: 320.66, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.16 },
        { upperLimit: 2499, marginalRate: 0.349, abatements: { a: 1, b: 1, c: 401.19, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.188 },
        { upperLimit: 3305, marginalRate: 0.3836, abatements: { a: 1, b: 1, c: 487.66, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.236 },
        { upperLimit: 5547, marginalRate: 0.3969, abatements: { a: 1, b: 1, c: 531.62, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.301 },
        { upperLimit: 20221, marginalRate: 0.4495, abatements: { a: 1, b: 1, c: 823.4, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.409 },
        { upperLimit: Number.POSITIVE_INFINITY, marginalRate: 0.4717, abatements: { a: 1, b: 1, c: 1272.31, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: null },
      ],
    },
    {
      id: "II",
      description: "Não casado com um ou mais dependentes",
      minDependents: 1,
      brackets: [
        { upperLimit: 920, marginalRate: 0, abatements: { a: 0, b: 0, c: 0, d: 0 }, dependentAbatement: 0, effectiveRateAtLimit: 0 },
        { upperLimit: 1042, marginalRate: 0.125, abatements: { a: 0.125, b: 2.6, c: 1273.85, d: 1 }, dependentAbatement: 34.29, effectiveRateAtLimit: 0.053 },
        { upperLimit: 1108, marginalRate: 0.157, abatements: { a: 0.157, b: 1.35, c: 1554.83, d: 1 }, dependentAbatement: 34.29, effectiveRateAtLimit: 0.072 },
        { upperLimit: 1154, marginalRate: 0.157, abatements: { a: 1, b: 1, c: 94.71, d: 0 }, dependentAbatement: 34.29, effectiveRateAtLimit: 0.075 },
        { upperLimit: 1212, marginalRate: 0.212, abatements: { a: 1, b: 1, c: 158.18, d: 0 }, dependentAbatement: 34.29, effectiveRateAtLimit: 0.081 },
        { upperLimit: 1819, marginalRate: 0.241, abatements: { a: 1, b: 1, c: 193.33, d: 0 }, dependentAbatement: 34.29, effectiveRateAtLimit: 0.135 },
        { upperLimit: 2119, marginalRate: 0.311, abatements: { a: 1, b: 1, c: 320.66, d: 0 }, dependentAbatement: 34.29, effectiveRateAtLimit: 0.16 },
        { upperLimit: 2499, marginalRate: 0.349, abatements: { a: 1, b: 1, c: 401.19, d: 0 }, dependentAbatement: 34.29, effectiveRateAtLimit: 0.188 },
        { upperLimit: 3305, marginalRate: 0.3836, abatements: { a: 1, b: 1, c: 487.66, d: 0 }, dependentAbatement: 34.29, effectiveRateAtLimit: 0.236 },
        { upperLimit: 5547, marginalRate: 0.3969, abatements: { a: 1, b: 1, c: 531.62, d: 0 }, dependentAbatement: 34.29, effectiveRateAtLimit: 0.301 },
        { upperLimit: 20221, marginalRate: 0.4495, abatements: { a: 1, b: 1, c: 823.4, d: 0 }, dependentAbatement: 34.29, effectiveRateAtLimit: 0.409 },
        { upperLimit: Number.POSITIVE_INFINITY, marginalRate: 0.4717, abatements: { a: 1, b: 1, c: 1272.31, d: 0 }, dependentAbatement: 34.29, effectiveRateAtLimit: null },
      ],
    },
    {
      id: "III",
      description: "Casado, único titular",
      brackets: [
        { upperLimit: 991, marginalRate: 0, abatements: { a: 0, b: 0, c: 0, d: 0 }, dependentAbatement: 0, effectiveRateAtLimit: 0 },
        { upperLimit: 1042, marginalRate: 0.125, abatements: { a: 0.125, b: 2.6, c: 1372.15, d: 1 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.022 },
        { upperLimit: 1108, marginalRate: 0.125, abatements: { a: 0.125, b: 1.35, c: 1677.85, d: 1 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.038 },
        { upperLimit: 1119, marginalRate: 0.125, abatements: { a: 1, b: 1, c: 96.17, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.039 },
        { upperLimit: 1432, marginalRate: 0.1272, abatements: { a: 1, b: 1, c: 98.64, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.058 },
        { upperLimit: 1962, marginalRate: 0.157, abatements: { a: 1, b: 1, c: 141.32, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.085 },
        { upperLimit: 2240, marginalRate: 0.1938, abatements: { a: 1, b: 1, c: 213.53, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.098 },
        { upperLimit: 2773, marginalRate: 0.2277, abatements: { a: 1, b: 1, c: 289.47, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.123 },
        { upperLimit: 3389, marginalRate: 0.257, abatements: { a: 1, b: 1, c: 370.72, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.148 },
        { upperLimit: 5965, marginalRate: 0.2881, abatements: { a: 1, b: 1, c: 476.12, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.208 },
        { upperLimit: 20265, marginalRate: 0.3843, abatements: { a: 1, b: 1, c: 1049.96, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.332 },
        { upperLimit: Number.POSITIVE_INFINITY, marginalRate: 0.4717, abatements: { a: 1, b: 1, c: 2821.13, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: null },
      ],
    },
    {
      id: "IV",
      description: "Não casado ou casado dois titulares sem dependentes - Pessoa com deficiência",
      maxDependents: 0,
      brackets: [
        { upperLimit: 1694, marginalRate: 0, abatements: { a: 0, b: 0, c: 0, d: 0 }, effectiveRateAtLimit: 0 },
        { upperLimit: 2063, marginalRate: 0.212, abatements: { a: 1, b: 1, c: 359.13, d: 0 }, effectiveRateAtLimit: 0.038 },
        { upperLimit: 2492, marginalRate: 0.311, abatements: { a: 1, b: 1, c: 563.37, d: 0 }, effectiveRateAtLimit: 0.085 },
        { upperLimit: 4487, marginalRate: 0.349, abatements: { a: 1, b: 1, c: 658.07, d: 0 }, effectiveRateAtLimit: 0.202 },
        { upperLimit: 4753, marginalRate: 0.3836, abatements: { a: 1, b: 1, c: 813.33, d: 0 }, effectiveRateAtLimit: 0.212 },
        { upperLimit: 6687, marginalRate: 0.3969, abatements: { a: 1, b: 1, c: 876.55, d: 0 }, effectiveRateAtLimit: 0.266 },
        { upperLimit: 20468, marginalRate: 0.4495, abatements: { a: 1, b: 1, c: 1228.29, d: 0 }, effectiveRateAtLimit: 0.389 },
        { upperLimit: Number.POSITIVE_INFINITY, marginalRate: 0.4717, abatements: { a: 1, b: 1, c: 1682.68, d: 0 }, effectiveRateAtLimit: null },
      ],
    },
    {
      id: "V",
      description: "Não casado, com um ou mais dependentes - Pessoa com deficiência",
      minDependents: 1,
      brackets: [
        { upperLimit: 1938, marginalRate: 0, abatements: { a: 0, b: 0, c: 0, d: 0 }, dependentAbatement: 0, effectiveRateAtLimit: 0 },
        { upperLimit: 2063, marginalRate: 0.2132, abatements: { a: 1, b: 1, c: 413.19, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.013 },
        { upperLimit: 2854, marginalRate: 0.311, abatements: { a: 1, b: 1, c: 614.96, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.096 },
        { upperLimit: 4504, marginalRate: 0.349, abatements: { a: 1, b: 1, c: 723.42, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.188 },
        { upperLimit: 6826, marginalRate: 0.3836, abatements: { a: 1, b: 1, c: 879.26, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.255 },
        { upperLimit: 7048, marginalRate: 0.3969, abatements: { a: 1, b: 1, c: 970.05, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.259 },
        { upperLimit: 20468, marginalRate: 0.4495, abatements: { a: 1, b: 1, c: 1340.78, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.384 },
        { upperLimit: Number.POSITIVE_INFINITY, marginalRate: 0.4717, abatements: { a: 1, b: 1, c: 1795.17, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: null },
      ],
    },
    {
      id: "VI",
      description: "Casado dois titulares, com um ou mais dependentes - Pessoa com deficiência",
      minDependents: 1,
      brackets: [
        { upperLimit: 1668, marginalRate: 0, abatements: { a: 0, b: 0, c: 0, d: 0 }, dependentAbatement: 0, effectiveRateAtLimit: 0 },
        { upperLimit: 2068, marginalRate: 0.2049, abatements: { a: 1, b: 1, c: 341.78, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.04 },
        { upperLimit: 2497, marginalRate: 0.241, abatements: { a: 1, b: 1, c: 416.44, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.074 },
        { upperLimit: 3107, marginalRate: 0.311, abatements: { a: 1, b: 1, c: 591.23, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.121 },
        { upperLimit: 4504, marginalRate: 0.349, abatements: { a: 1, b: 1, c: 709.3, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.192 },
        { upperLimit: 6826, marginalRate: 0.3836, abatements: { a: 1, b: 1, c: 865.14, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.257 },
        { upperLimit: 7048, marginalRate: 0.3969, abatements: { a: 1, b: 1, c: 955.93, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.261 },
        { upperLimit: 20468, marginalRate: 0.4495, abatements: { a: 1, b: 1, c: 1326.66, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: 0.385 },
        { upperLimit: Number.POSITIVE_INFINITY, marginalRate: 0.4717, abatements: { a: 1, b: 1, c: 1781.05, d: 0 }, dependentAbatement: 21.43, effectiveRateAtLimit: null },
      ],
    },
    {
      id: "VII",
      description: "Casado, único titular - Pessoa com deficiência",
      brackets: [
        { upperLimit: 2325, marginalRate: 0, abatements: { a: 0, b: 0, c: 0, d: 0 }, dependentAbatement: 0, effectiveRateAtLimit: 0 },
        { upperLimit: 3494, marginalRate: 0.2277, abatements: { a: 1, b: 1, c: 529.41, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.076 },
        { upperLimit: 3761, marginalRate: 0.257, abatements: { a: 1, b: 1, c: 631.79, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.089 },
        { upperLimit: 6687, marginalRate: 0.2881, abatements: { a: 1, b: 1, c: 748.76, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.176 },
        { upperLimit: 20468, marginalRate: 0.4244, abatements: { a: 1, b: 1, c: 1660.2, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: 0.343 },
        { upperLimit: Number.POSITIVE_INFINITY, marginalRate: 0.4717, abatements: { a: 1, b: 1, c: 2628.34, d: 0 }, dependentAbatement: 42.86, effectiveRateAtLimit: null },
      ],
    },
  ],
};

/**
 * Finds the withholding table with an identifier.
 *
 * @param {unknown} tableId - A table identifier such as "III".
 * @returns {object | undefined} The table, or undefined when no table has that identifier.
 */
export function findIrsTable(tableId) {
  return irsPt.tables.find((table) => table.id === tableId);
}

/**
 * Resolves the withholding table of a proposal. Unknown identifiers fall back to the default table,
 * so the calculator and the editor always have a table to work with.
 *
 * @param {unknown} tableId - A table identifier such as "III".
 * @returns {object} The matching table, or the default one.
 */
export function getIrsTable(tableId) {
  return findIrsTable(tableId) ?? findIrsTable(irsPt.defaultTableId);
}
