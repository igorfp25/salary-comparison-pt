import assert from "node:assert/strict";
import test from "node:test";

import { findIrsTable, getIrsTable, irsPt } from "../../src/data/irs-pt-brackets.js";

// The published formula, written out here independently of the calculator and without its
// rounding: R x marginal rate - abatement, as a fraction of R, with no dependants.
function unroundedRateAt(bracket, remuneration) {
  const { a, b, c, d } = bracket.abatements;
  const withheld = bracket.marginalRate * remuneration - a * b * (c - d * remuneration);
  return withheld / remuneration;
}

function rateAt(table, remuneration) {
  return unroundedRateAt(table.brackets.find((bracket) => remuneration <= bracket.upperLimit), remuneration);
}

const finiteBrackets = (table) => table.brackets.filter((bracket) => Number.isFinite(bracket.upperLimit));

test("the withholding tables are the seven mainland Category A tables, with unique identifiers", () => {
  assert.deepEqual(irsPt.tables.map((table) => table.id), ["I", "II", "III", "IV", "V", "VI", "VII"]);
  assert.equal(irsPt.category, "A");
  assert.equal(irsPt.area, "Continente");
  for (const table of irsPt.tables) {
    assert.equal(typeof table.description, "string", `table ${table.id}`);
    assert.ok(table.description.trim().length > 0, `table ${table.id}`);
  }
});

test("the default table exists and unknown identifiers resolve to it", () => {
  const defaultTable = findIrsTable(irsPt.defaultTableId);

  assert.equal(defaultTable?.id, "I");
  assert.equal(findIrsTable("XIV"), undefined);
  for (const unknown of ["XIV", "", undefined, null, 3, "iii"]) {
    assert.equal(getIrsTable(unknown), defaultTable, JSON.stringify(unknown));
  }
  assert.equal(getIrsTable("III").description, "Casado, único titular");
});

test("the table metadata identifies the year, source and start date shown to users", () => {
  assert.ok(Number.isInteger(irsPt.year));
  assert.match(irsPt.legalSource, /Despacho/);
  assert.match(irsPt.effectiveFrom, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Date(`${irsPt.effectiveFrom}T00:00:00Z`).getUTCFullYear(), irsPt.year);
});

test("every table has ascending bracket limits ending with an open-ended bracket", () => {
  for (const table of irsPt.tables) {
    const limits = table.brackets.map((bracket) => bracket.upperLimit);
    assert.equal(limits.at(-1), Number.POSITIVE_INFINITY, `table ${table.id}`);
    assert.ok(limits.every((limit, index) => index === 0 || limit > limits[index - 1]), `table ${table.id}: ${limits}`);
  }
});

test("every bracket's rates and factors are within their published ranges", () => {
  for (const table of irsPt.tables) {
    for (const bracket of table.brackets) {
      const where = `table ${table.id}, limit ${bracket.upperLimit}`;
      assert.ok(bracket.marginalRate >= 0 && bracket.marginalRate < 1, where);
      assert.ok([0, 1].includes(bracket.abatements.d), where);
      assert.ok((bracket.dependentAbatement ?? 0) >= 0, where);
    }
  }
});

// The effective rate column is informative only, so it is not used in calculations. Recomputing it
// from the other columns catches a transcription error in a limit, a rate or an abatement.
test("the published effective rate at each bracket limit matches the bracket's own figures", () => {
  for (const table of irsPt.tables) {
    for (const bracket of finiteBrackets(table)) {
      const published = bracket.effectiveRateAtLimit;
      const computed = Math.round(unroundedRateAt(bracket, bracket.upperLimit) * 1000) / 1000;
      assert.equal(computed, published, `table ${table.id}, limit ${bracket.upperLimit}`);
    }
    assert.equal(table.brackets.at(-1).effectiveRateAtLimit, null, `table ${table.id}`);
  }
});

test("every table is continuous at its bracket limits", () => {
  for (const table of irsPt.tables) {
    for (const { upperLimit } of finiteBrackets(table)) {
      const jump = rateAt(table, upperLimit + 0.01) - rateAt(table, upperLimit);
      assert.ok(Math.abs(jump) <= 0.0002, `table ${table.id}: jump of ${jump} at ${upperLimit}`);
    }
  }
});

test("tables for households with dependants require one, and the table without them has no abatement for them", () => {
  const withDependants = irsPt.tables.filter((table) => table.minDependents !== undefined).map((table) => table.id);
  const withoutDependants = irsPt.tables.filter((table) => table.maxDependents !== undefined).map((table) => table.id);

  assert.deepEqual(withDependants, ["II", "V", "VI"]);
  assert.ok(withDependants.every((id) => findIrsTable(id).minDependents === 1));
  assert.deepEqual(withoutDependants, ["IV"]);
  assert.equal(findIrsTable("IV").maxDependents, 0);
  assert.ok(findIrsTable("IV").brackets.every((bracket) => bracket.dependentAbatement === undefined));
});

test("the large-family rule lowers the marginal rate by one point from three dependants", () => {
  assert.deepEqual(irsPt.largeFamilyRule, { minDependents: 3, marginalRateReduction: 0.01 });
});
