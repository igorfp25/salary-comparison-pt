import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { findIrsTable, irsPt } from "../../src/data/irs-pt-brackets.js";
import { setLanguage } from "../../src/i18n/language.js";
import { pt } from "../../src/i18n/pt.js";
import { formatDate, formatMoney } from "../../src/ui/format.js";
import { openIrsTableDialog, renderIrsTableDetails } from "../../src/ui/irs-table-dialog.js";

const copy = pt.irsTableDetails;

afterEach(() => setLanguage("pt"));

function render(tableId, dependents = 0) {
  return renderIrsTableDetails(findIrsTable(tableId), dependents);
}

// Splits the brackets table body into one chunk per row, in display order.
function bracketRows(html) {
  const body = html.match(/<tbody>(.*?)<\/tbody>/s)?.[1] ?? "";
  return body.split("<tr>").slice(1);
}

function cells(row) {
  return [...row.matchAll(/<t[hd][^>]*>([^<]*)<\/t[hd]>/g)].map((match) => match[1]);
}

test("the details name the table and show its year, area, income category, source and start date", () => {
  const html = render("III");

  assert.match(html, /<h2 id="irs-table-dialog-title"[^>]*>Tabela III - Casado, único titular<\/h2>/);
  assert.ok(html.includes(`<dt>${copy.year}</dt><dd>${irsPt.year}</dd>`));
  assert.ok(html.includes(`<dt>${copy.area}</dt><dd>Continente</dd>`));
  assert.ok(html.includes(`<dd>Categoria A (trabalho dependente)</dd>`));
  assert.ok(html.includes(`<dd>${irsPt.legalSource}</dd>`));
  assert.ok(html.includes(`<dt>${copy.effectiveFrom}</dt><dd>${formatDate(irsPt.effectiveFrom)}</dd>`));
  assert.match(html, /<form method="dialog" class="irs-table-details">/);
  assert.ok(html.includes(`<button type="submit">${copy.close}</button>`));
});

test("the details list every bracket of the table, the open-ended one last", () => {
  const table = findIrsTable("III");
  const rows = bracketRows(render("III"));

  assert.equal(rows.length, table.brackets.length);
  assert.deepEqual(cells(rows[0]), [`Até ${formatMoney(991)}`, "0,00%", formatMoney(0), formatMoney(0), "0,0%"]);
  // The last bracket starts above the previous limit and has no effective rate at a limit.
  assert.deepEqual(cells(rows.at(-1)), [`Superior a ${formatMoney(20265)}`, "47,17%", formatMoney(2821.13), formatMoney(42.86), copy.notApplicable]);
});

test("abatements that depend on the remuneration are shown as their published formula", () => {
  const [, formulaRow, secondFormulaRow, fixedRow] = bracketRows(render("I"));

  assert.deepEqual(cells(formulaRow), [`Até ${formatMoney(1042)}`, "12,50%", "12,50% × 2,60 × (1273,85 − R)", formatMoney(21.43), "5,3%"]);
  assert.equal(cells(secondFormulaRow)[2], "15,70% × 1,35 × (1554,83 − R)");
  assert.equal(cells(fixedRow)[2], formatMoney(94.71));
});

test("the column and formula for dependants are left out for the table without dependants", () => {
  const withDependants = render("I");
  const withoutDependants = render("IV");

  assert.ok(withDependants.includes(`<th scope="col">${copy.columns.dependentAbatement}</th>`));
  assert.ok(withDependants.includes(copy.formula));
  assert.ok(!withoutDependants.includes(copy.columns.dependentAbatement));
  assert.ok(withoutDependants.includes(copy.formulaWithoutDependents));
  assert.ok(bracketRows(withoutDependants).every((row) => cells(row).length === 4));
});

test("the large-family note appears only when the proposal has enough dependants for the rule", () => {
  const { minDependents } = irsPt.largeFamilyRule;

  assert.doesNotMatch(render("I", minDependents - 1), /dialog-callout/);
  const html = render("III", minDependents);
  assert.match(html, /<p class="dialog-callout">Esta proposta tem 3 dependentes: com 3 ou mais, a taxa marginal máxima de cada escalão é reduzida em 1 p\.p\., sem alterar as parcelas a abater\.<\/p>/);
  // The table still shows the published marginal rates.
  assert.equal(cells(bracketRows(html).at(-1))[1], "47,17%");
});

// The dialog's only button is at the end, below a long table, so focusing it first would open the
// dialog scrolled past the table's name, year and source.
test("the heading takes the initial focus, so the dialog opens at the top", () => {
  assert.match(render("I"), /<h2 id="irs-table-dialog-title" tabindex="-1" autofocus>/);
});

test("the details say what they leave out and where to confirm the table in force", () => {
  const html = render("I");

  assert.ok(html.includes(copy.notIncluded));
  assert.ok(html.includes(copy.checkCurrent));
  assert.doesNotMatch(html, /<a\s/, "no links: the app makes no network requests");
});

test("table text from the data is escaped", () => {
  const injected = "<img src=x onerror=alert(1)>";
  const table = { ...findIrsTable("I"), id: injected, description: injected };

  const html = renderIrsTableDetails(table, 0);

  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img src=x/);
});

test("opening the dialog shows the proposal's own table as a modal", () => {
  const dialog = { innerHTML: "", open: false, showModal() { this.open = true; } };

  openIrsTableDialog(dialog, { irsTableId: "VII", irsDependents: 0 });
  assert.equal(dialog.open, true);
  assert.match(dialog.innerHTML, /Tabela VII - Casado, único titular - Pessoa com deficiência/);

  // An unknown table is shown as the default one, which is the table the calculator uses.
  openIrsTableDialog(dialog, { irsTableId: "XIV", irsDependents: 0 });
  assert.match(dialog.innerHTML, /<h2 id="irs-table-dialog-title"[^>]*>Tabela I - /);
});

test("in English, the details translate the official text and format every figure the English way", () => {
  setLanguage("en");
  const html = render("I");
  const [, formulaRow] = bracketRows(html);

  assert.match(html, />Table I - Unmarried without dependants, or married with two earners<\/h2>/);
  assert.ok(html.includes("<dt>Territory</dt><dd>Mainland Portugal</dd>"));
  assert.ok(html.includes("<dt>In force since</dt><dd>1 January 2026</dd>"));
  assert.deepEqual(cells(formulaRow), ["Up to €1,042.00", "12.50%", "12.50% × 2.60 × (1,273.85 − R)", "€21.43", "5.3%"]);
  // The legal source keeps its official name, which is how users find it.
  assert.ok(html.includes(`<dt>Source</dt><dd>${irsPt.legalSource}</dd>`));
});
