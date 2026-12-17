import assert from "node:assert/strict";
import test from "node:test";

import { LINE_KINDS } from "../../src/calculator.js";
import { pt } from "../../src/i18n/pt.js";
import {
  initialiseDetailedResultToggles,
  lineLabel,
  renderDetailedResults,
  renderSummaryResults,
} from "../../src/ui/output-cards.js";

const detailResult = {
  id: "offer-a",
  name: "Offer A",
  annualGross: 42000,
  annualNet: 30000,
  averageMonthlyNet: 2500,
  lines: [{ kind: LINE_KINDS.baseSalary, annualGross: 42000, annualNet: 30000 }],
};

// Uses a minimal rendering target because summary generation only requires an innerHTML property.
test("summary cards include annual gross, monthly net and the applied IRS rate", () => {
  const container = { innerHTML: "" };

  renderSummaryResults(container, [{
    id: "offer-a",
    name: "Offer A",
    annualNet: 30000,
    annualGross: 42000,
    averageMonthlyNet: 2500,
    irsRate: 0.2,
  }]);

  assert.match(container.innerHTML, /Bruto anual/);
  assert.match(container.innerHTML, /Média mensal líquida/);
  assert.match(container.innerHTML, new RegExp(pt.results.summary.irsRate));
  assert.match(container.innerHTML, /20%/);
});

test("detailed proposal groups render their line items expanded by default", () => {
  const container = { innerHTML: "" };

  renderDetailedResults(container, [{
    id: "offer-a",
    name: "Offer A",
    annualGross: 42000,
    annualNet: 30000,
    averageMonthlyNet: 2500,
    lines: [{ label: "Base salary", annualGross: 42000, annualNet: 30000 }],
  }]);

  assert.match(container.innerHTML, /class="proposal-details"/);
  assert.match(container.innerHTML, /aria-expanded="true"/);
  assert.match(container.innerHTML, /Ocultar rubricas/);
  assert.doesNotMatch(container.innerHTML, /class="detail-line" hidden/);
});

test("detailed proposal groups omit line items whose amounts are all zero", () => {
  const container = { innerHTML: "" };

  renderDetailedResults(container, [{
    id: "offer-a",
    name: "Offer A",
    annualGross: 42000,
    annualNet: 30000,
    averageMonthlyNet: 2500,
    lines: [
      { label: "Base salary", annualGross: 42000, annualNet: 30000 },
      { label: "Taxable meal allowance", annualGross: 0, annualNet: 0 },
    ],
  }]);

  assert.match(container.innerHTML, /Base salary/);
  assert.doesNotMatch(container.innerHTML, /Taxable meal allowance/);
});

test("detailed result toggles hide and restore a proposal's line items", () => {
  const attributes = new Map([["aria-expanded", "true"]]);
  const lines = [{ hidden: false }, { hidden: false }];
  const proposalDetails = { querySelectorAll: () => lines };
  const button = {
    dataset: { showLabel: "Show lines", hideLabel: "Hide lines" },
    textContent: "Hide lines",
    getAttribute: (name) => attributes.get(name),
    setAttribute: (name, value) => attributes.set(name, value),
    closest: () => proposalDetails,
  };
  const container = {
    addEventListener: (_event, listener) => { container.listener = listener; },
  };

  initialiseDetailedResultToggles(container);
  const target = { closest: () => button };

  container.listener({ target });
  assert.deepEqual(lines.map((line) => line.hidden), [true, true]);
  assert.equal(button.getAttribute("aria-expanded"), "false");
  assert.equal(button.textContent, "Show lines");

  container.listener({ target });
  assert.deepEqual(lines.map((line) => line.hidden), [false, false]);
  assert.equal(button.getAttribute("aria-expanded"), "true");
  assert.equal(button.textContent, "Hide lines");
});

test("summary results end with the notes explaining the estimates", () => {
  const container = { innerHTML: "" };

  renderSummaryResults(container, [{ id: "a", name: "A", annualNet: 1, annualGross: 1, averageMonthlyNet: 1, irsRate: 0 }]);

  assert.match(container.innerHTML, /class="results-notes"/);
  for (const note of pt.results.notes) assert.ok(container.innerHTML.includes(note));
});

test("line labels prefer the user's description, then the income type, then the line kind", () => {
  assert.equal(lineLabel({ kind: LINE_KINDS.income, type: "carAllowance", label: "Viatura BMW" }), "Viatura BMW");
  assert.equal(lineLabel({ kind: LINE_KINDS.income, type: "carAllowance", label: "" }), pt.incomeTypes.carAllowance);
  assert.equal(lineLabel({ kind: LINE_KINDS.income, type: "unknown", label: "" }), pt.results.lines.income);
  assert.equal(lineLabel({ kind: LINE_KINDS.baseSalary }), pt.results.lines.baseSalary);
  assert.equal(lineLabel({ kind: LINE_KINDS.deduction, label: "" }), pt.results.lines.deduction);
});

test("detail lines use translated labels and escape user descriptions", () => {
  const container = { innerHTML: "" };

  renderDetailedResults(container, [{
    ...detailResult,
    lines: [
      { kind: LINE_KINDS.baseSalary, annualGross: 42000, annualNet: 30000 },
      { kind: LINE_KINDS.deduction, label: "<b>Seguro</b>", annualGross: 0, annualNet: -100 },
    ],
  }]);

  assert.ok(container.innerHTML.includes(pt.results.lines.baseSalary));
  assert.match(container.innerHTML, /&lt;b&gt;Seguro&lt;\/b&gt;/);
});

test("collapsed proposals stay collapsed when results are rendered again", () => {
  const container = { innerHTML: "" };

  renderDetailedResults(container, [detailResult], new Set(["offer-a"]));

  assert.match(container.innerHTML, /data-proposal-id="offer-a"[^>]*aria-expanded="false"/);
  assert.match(container.innerHTML, /class="detail-line" hidden/);
  assert.ok(container.innerHTML.includes(pt.results.details.showLines));
});

test("toggling details records which proposals are collapsed", () => {
  const collapsed = new Set();
  const attributes = new Map([["aria-expanded", "true"]]);
  const button = {
    dataset: { proposalId: "offer-a", showLabel: "Show", hideLabel: "Hide" },
    getAttribute: (name) => attributes.get(name),
    setAttribute: (name, value) => attributes.set(name, value),
    closest: () => ({ querySelectorAll: () => [] }),
  };
  const container = { addEventListener: (_event, listener) => { container.listener = listener; } };
  const target = { closest: () => button };

  initialiseDetailedResultToggles(container, collapsed);
  container.listener({ target });
  assert.deepEqual([...collapsed], ["offer-a"]);
  container.listener({ target });
  assert.deepEqual([...collapsed], []);
});
