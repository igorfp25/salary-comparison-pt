import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { LINE_KINDS } from "../../src/calculator.js";
import { en } from "../../src/i18n/en.js";
import { setLanguage } from "../../src/i18n/language.js";
import { pt } from "../../src/i18n/pt.js";
import { formatMoney, formatPercent } from "../../src/ui/format.js";
import {
  createDetailPreferences,
  DETAIL_VIEWS,
  initialiseDetailedResultControls,
  lineLabel,
  renderDetailedResults,
  renderSummaryResults,
} from "../../src/ui/output-cards.js";

afterEach(() => setLanguage("pt"));

const detailResult = {
  id: "offer-a",
  name: "Offer A",
  annualGross: 42000,
  annualNet: 30000,
  averageMonthlyNet: 2500,
  lines: [{ kind: LINE_KINDS.baseSalary, annualGross: 42000, annualNet: 30000 }],
};

function summaryResult(overrides = {}) {
  return {
    id: "offer-a",
    name: "Offer A",
    annualNet: 30000,
    annualGross: 42000,
    averageMonthlyNet: 2500,
    irsRate: 0.2,
    irsTableId: "I",
    irsDependents: 0,
    rnhEnabled: false,
    rnhLimit: 0.2,
    ...overrides,
  };
}

function renderSummary(results) {
  const container = { innerHTML: "" };
  renderSummaryResults(container, results);
  return container.innerHTML;
}

function renderDetails(results, preferences) {
  const container = { innerHTML: "" };
  renderDetailedResults(container, results, preferences);
  return container.innerHTML;
}

// Splits the summary markup into one chunk per card, in display order.
function summaryCards(html) {
  return html.split('<article class="summary-card').slice(1);
}

// Provides the minimal delegated-event behaviour the detail controls need, without a browser.
function createDetailContainer() {
  const listeners = new Map();
  return {
    addEventListener: (name, listener) => listeners.set(name, listener),
    dispatch: (name, event) => listeners.get(name)(event),
  };
}

// Uses a minimal rendering target because summary generation only requires an innerHTML property.
test("summary cards include annual gross, monthly net and the applied IRS rate", () => {
  const html = renderSummary([summaryResult()]);

  assert.match(html, /Bruto anual/);
  assert.match(html, /Média mensal líquida/);
  assert.ok(html.includes(pt.results.summary.irsRate));
  assert.match(html, /20%/);
});

test("a single proposal is not compared, so it has no best badge, rank or gap", () => {
  const html = renderSummary([summaryResult()]);

  assert.doesNotMatch(html, /is-best|is-rank|key-result-delta|best-result-notice/);
});

test("compared proposals show the best one, the rank of the others and their gap to the best", () => {
  const html = renderSummary([
    summaryResult({ id: "a", name: "Lower", annualNet: 25000 }),
    summaryResult({ id: "b", name: "Higher", annualNet: 30000 }),
  ]);
  const [lower, higher] = summaryCards(html);

  assert.match(html, /class="best-result-notice"[\s\S]*Higher/);
  assert.match(higher, /^ is-best/);
  assert.ok(higher.includes(pt.results.summary.bestBadge));
  assert.ok(lower.includes(`${pt.results.summary.rankLabel} </span>2.º`));
  assert.ok(lower.includes(`−${formatMoney(5000)} face à melhor`));
});

test("a proposal whose annual net equals the best one is reported as a tie, not as a zero gap", () => {
  const html = renderSummary([
    summaryResult({ id: "a", name: "Original" }),
    summaryResult({ id: "b", name: "Copy" }),
  ]);
  const [original, copy] = summaryCards(html);

  assert.match(original, /^ is-best/);
  assert.ok(copy.includes(pt.results.summary.tieWithBest));
  assert.ok(copy.includes("</span>1.º"), "equal nets share the first rank");
  assert.doesNotMatch(copy, /face à melhor/);
});

test("summary cards show an RNH badge with the limit only for proposals that enable it", () => {
  const html = renderSummary([
    summaryResult({ id: "a", rnhEnabled: true, rnhLimit: 0.2 }),
    summaryResult({ id: "b", rnhEnabled: false }),
    summaryResult({ id: "c", rnhEnabled: true, rnhLimit: 0.155 }),
  ]);
  const [withRnh, withoutRnh, withOwnLimit] = summaryCards(html);

  assert.match(withRnh, /class="result-badge is-rnh" title="Taxa de IRS limitada a 20% pelo RNH">RNH 20%</);
  assert.doesNotMatch(withoutRnh, /is-rnh/);
  assert.ok(withOwnLimit.includes(`>RNH ${formatPercent(0.155)}<`), "each badge shows its proposal's own limit");
});

test("summary cards escape proposal names and name unnamed proposals", () => {
  const html = renderSummary([
    summaryResult({ id: "a", name: "<img src=x onerror=alert(1)>", annualNet: 40000 }),
    summaryResult({ id: "b", name: "  " }),
  ]);

  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img src=x/);
  assert.ok(html.includes(pt.proposal.unnamed));
});

test("summary results end with the notes explaining the estimates", () => {
  const html = renderSummary([summaryResult()]);

  assert.match(html, /class="results-notes"/);
  for (const note of pt.results.notes) assert.ok(html.includes(note));
});

test("detail tables group the annual and average monthly columns under two header rows", () => {
  const html = renderDetails([detailResult]);
  const copy = pt.results.details;

  assert.match(html, /<th scope="col" rowspan="2" class="details-item-header">Rubrica<\/th>/);
  assert.match(html, new RegExp(`colspan="3" class="period-group period-annual period-start">${copy.annualGroup}<`));
  assert.match(html, new RegExp(`colspan="3" class="period-group period-monthly period-start">${copy.monthlyGroup}<`));
  assert.equal(html.match(new RegExp(`>${copy.gross}</th>`, "g")).length, 2);
});

test("detail rows show annual amounts and their monthly averages, with the calculator's monthly net total", () => {
  const html = renderDetails([{ ...detailResult, averageMonthlyNet: 2500.01 }]);
  const footer = html.slice(html.indexOf("<tfoot>"), html.indexOf("</tfoot>"));

  assert.ok(html.includes(`<td class="period-annual period-start">${formatMoney(42000)}</td>`));
  assert.ok(html.includes(`<td class="period-monthly period-start">${formatMoney(3500)}</td>`));
  assert.ok(footer.includes(`<td class="period-monthly">${formatMoney(2500.01)}</td>`));
});

test("the complete view is the default and the selected view drives which columns show", () => {
  assert.match(renderDetails([detailResult]), /data-detail-view="complete"/);
  assert.match(renderDetails([detailResult]), /name="detail-view" value="complete" checked/);

  const monthly = renderDetails([detailResult], { ...createDetailPreferences(), view: DETAIL_VIEWS.monthly });
  assert.match(monthly, /data-detail-view="monthly"/);
  assert.match(monthly, /name="detail-view" value="monthly" checked/);
  assert.doesNotMatch(monthly, /value="complete" checked/);
});

test("detailed proposal groups render their line items expanded by default", () => {
  const html = renderDetails([{
    ...detailResult,
    lines: [{ label: "Base salary", annualGross: 42000, annualNet: 30000 }],
  }]);

  assert.match(html, /class="proposal-details"/);
  assert.match(html, /aria-controls="detail-lines-offer-a" aria-expanded="true"/);
  assert.match(html, /Ocultar rubricas/);
  assert.match(html, /<tbody id="detail-lines-offer-a" class="detail-lines">/);
});

test("detailed proposal groups omit line items whose amounts are all zero", () => {
  const html = renderDetails([{
    ...detailResult,
    lines: [
      { label: "Base salary", annualGross: 42000, annualNet: 30000 },
      { label: "Taxable meal allowance", annualGross: 0, annualNet: 0 },
    ],
  }]);

  assert.match(html, /Base salary/);
  assert.doesNotMatch(html, /Taxable meal allowance/);
});

test("collapsed proposals stay collapsed when results are rendered again", () => {
  const preferences = createDetailPreferences();
  preferences.collapsedProposalIds.add("offer-a");

  const html = renderDetails([detailResult], preferences);

  assert.match(html, /data-proposal-id="offer-a"[^>]*aria-expanded="false"/);
  assert.match(html, /class="detail-lines" hidden/);
  assert.ok(html.includes(pt.results.details.showLines));
});

test("detail headings and captions escape proposal names", () => {
  const html = renderDetails([{ ...detailResult, id: "\"><b>id", name: "<b>Offer</b>" }]);

  assert.doesNotMatch(html, /<b>/);
  assert.match(html, /Detalhe por rubrica: &lt;b&gt;Offer&lt;\/b&gt;/);
  assert.match(html, /data-proposal-id="&quot;&gt;&lt;b&gt;id"/);
});

test("detail toggles hide and restore a proposal's line items and record the choice", () => {
  const preferences = createDetailPreferences();
  const attributes = new Map([["aria-expanded", "true"]]);
  const lines = { hidden: false };
  const button = {
    dataset: { proposalId: "offer-a", showLabel: "Show lines", hideLabel: "Hide lines" },
    textContent: "Hide lines",
    getAttribute: (name) => attributes.get(name),
    setAttribute: (name, value) => attributes.set(name, value),
    closest: () => ({ querySelector: () => lines }),
  };
  const container = createDetailContainer();
  initialiseDetailedResultControls(container, preferences);
  const event = { target: { closest: () => button } };

  container.dispatch("click", event);
  assert.equal(lines.hidden, true);
  assert.equal(button.getAttribute("aria-expanded"), "false");
  assert.equal(button.textContent, "Show lines");
  assert.deepEqual([...preferences.collapsedProposalIds], ["offer-a"]);

  container.dispatch("click", event);
  assert.equal(lines.hidden, false);
  assert.equal(button.getAttribute("aria-expanded"), "true");
  assert.equal(button.textContent, "Hide lines");
  assert.deepEqual([...preferences.collapsedProposalIds], []);
});

test("choosing a detail view updates the tables in place and records the choice", () => {
  const preferences = createDetailPreferences();
  const card = { dataset: { detailView: DETAIL_VIEWS.complete } };
  const container = createDetailContainer();
  initialiseDetailedResultControls(container, preferences);

  container.dispatch("change", { target: { name: "detail-view", value: DETAIL_VIEWS.annual, closest: () => card } });
  assert.equal(preferences.view, DETAIL_VIEWS.annual);
  assert.equal(card.dataset.detailView, DETAIL_VIEWS.annual);

  // Unknown values are ignored, so the view attribute only ever holds a supported view.
  container.dispatch("change", { target: { name: "detail-view", value: "weekly", closest: () => card } });
  assert.equal(preferences.view, DETAIL_VIEWS.annual);
});

test("line labels prefer the user's description, then the income type, then the line kind", () => {
  assert.equal(lineLabel({ kind: LINE_KINDS.income, type: "carAllowance", label: "Viatura BMW" }), "Viatura BMW");
  assert.equal(lineLabel({ kind: LINE_KINDS.income, type: "carAllowance", label: "" }), pt.incomeTypes.carAllowance);
  assert.equal(lineLabel({ kind: LINE_KINDS.income, type: "unknown", label: "" }), pt.results.lines.income);
  assert.equal(lineLabel({ kind: LINE_KINDS.baseSalary }), pt.results.lines.baseSalary);
  assert.equal(lineLabel({ kind: LINE_KINDS.deduction, label: "" }), pt.results.lines.deduction);
});

test("detail lines use translated labels and escape user descriptions", () => {
  const html = renderDetails([{
    ...detailResult,
    lines: [
      { kind: LINE_KINDS.baseSalary, annualGross: 42000, annualNet: 30000 },
      { kind: LINE_KINDS.deduction, label: "<b>Seguro</b>", annualGross: 0, annualNet: -100 },
    ],
  }]);

  assert.ok(html.includes(pt.results.lines.baseSalary));
  assert.match(html, /&lt;b&gt;Seguro&lt;\/b&gt;/);
});

test("summary cards name the withholding table and dependants behind their IRS rate, as briefly as possible", () => {
  const html = renderSummary([
    summaryResult({ id: "a", irsTableId: "I", irsDependents: 0 }),
    summaryResult({ id: "b", irsTableId: "II", irsDependents: 1 }),
    summaryResult({ id: "c", irsTableId: "III", irsDependents: 2 }),
  ]);
  const [withoutDependants, withOne, withTwo] = summaryCards(html);

  assert.match(withoutDependants, /class="result-badge is-irs-table" title="Tabela I - Não casado sem dependentes ou casado dois titulares">Tabela I</);
  assert.match(withOne, /title="Tabela II - Não casado com um ou mais dependentes · 1 dependente">Tabela II · 1 dep\.</);
  assert.match(withTwo, /title="Tabela III - Casado, único titular · 2 dependentes">Tabela III · 2 dep\.</);
});

test("the withholding table badge comes before the RNH badge", () => {
  const [card] = summaryCards(renderSummary([summaryResult({ rnhEnabled: true })]));

  assert.ok(card.indexOf("is-irs-table") < card.indexOf("is-rnh"));
});

test("results without a known withholding table show no table badge", () => {
  const [card] = summaryCards(renderSummary([summaryResult({ irsTableId: "XIV" })]));

  assert.doesNotMatch(card, /is-irs-table/);
});

test("summary cards and their notes follow the active language", () => {
  setLanguage("en");
  const html = renderSummary([
    summaryResult({ id: "a", annualNet: 25000, irsTableId: "II", irsDependents: 1, rnhEnabled: true }),
    summaryResult({ id: "b", annualNet: 30000 }),
  ]);
  const [lower, higher] = summaryCards(html);

  assert.ok(higher.includes(`>${en.results.summary.bestBadge}<`));
  assert.ok(lower.includes(`${en.results.summary.rankLabel} </span>#2`));
  assert.ok(lower.includes("−€5,000.00 vs the best"));
  assert.match(lower, /title="Table II - Unmarried with one or more dependants · 1 dependant">Table II · 1 dep\.</);
  assert.match(lower, /title="IRS rate capped at 20% under NHR">NHR 20%</);
  for (const note of en.results.notes) assert.ok(html.includes(note));
});

test("detail tables and the names of their lines follow the active language", () => {
  setLanguage("en");
  const copy = en.results.details;
  const html = renderDetails([{
    ...detailResult,
    lines: [
      ...detailResult.lines,
      { kind: LINE_KINDS.income, type: "carAllowance", label: "", annualGross: 100, annualNet: 80 },
    ],
  }]);

  for (const header of [copy.item, copy.annualGroup, copy.monthlyGroup, copy.gross, copy.discounts, copy.net, copy.total]) {
    assert.ok(html.includes(`>${header}</th>`), header);
  }
  for (const view of Object.values(DETAIL_VIEWS)) assert.ok(html.includes(`<span>${copy.views[view]}</span>`), view);
  assert.ok(html.includes(`>${en.results.lines.baseSalary}</th>`));
  assert.ok(html.includes(`>${en.incomeTypes.carAllowance}</th>`));
  assert.ok(html.includes(">€42,000.00</td>"));
});
